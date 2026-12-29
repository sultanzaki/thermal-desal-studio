import type { Sql } from './db.ts';
import { HttpError, hit, isEmail, normalizeEmail, revokeSessions, type Role } from './auth.ts';
import { hashPassword, verifyPassword } from './password.ts';

export interface UserRow { id: string; email: string; name: string; role: Role; enabled: boolean; created_at: Date; project_count: number }

export const listUsers = (sql: Sql) => sql<UserRow[]>`
  select u.id, u.email, u.name, u.role, u.enabled, u.created_at,
         (select count(*)::int from projects p where p.user_id = u.id) as project_count
  from users u order by u.created_at`;

const cleanName = (v: unknown) => {
  const name = String(v ?? '').trim();
  if (name.length > 80) throw new HttpError(400, 'Name must be at most 80 characters.');
  return name;
};
const asRole = (v: unknown): Role => {
  if (v !== 'admin' && v !== 'user') throw new HttpError(400, 'Role must be admin or user.');
  return v;
};
const hashOrThrow = async (pw: unknown) => {
  try { return await hashPassword(pw as string); } catch (e) { throw new HttpError(400, (e as Error).message); }
};

export async function createUser(sql: Sql, input: { email: unknown; name?: unknown; password: unknown; role?: unknown}) {
  const email = normalizeEmail(input.email);
  if (!isEmail(email)) throw new HttpError(400, 'Enter a valid email address.');
  const role = input.role === undefined ? 'user' : asRole(input.role);
  const hash = await hashOrThrow(input.password);
  try {
    const [row] = await sql<{ id: string }[]>`insert into users (email, name, password_hash, role) values (${email}, ${cleanName(input.name)}, ${hash}, ${role}) returning id`;
    return row.id;
  } catch (e) {
    if ((e as { code?: string }).code === '23505') throw new HttpError(409, 'A user with this email already exists.');
    throw e;
  }
}

/** Admin edit. Refuses changes that would leave the system without an enabled admin. */
export async function updateUser(sql: Sql, actorId: string, id: string, patch: { name?: unknown; role?: unknown; enabled?: unknown; password?: unknown}) {
  const passwordHash = patch.password === undefined ? null : await hashOrThrow(patch.password);
  await sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(7243002)`;
    const [user] = await tx<{ role: Role; enabled: boolean; name: string }[]>`select role, enabled, name from users where id = ${id} for update`;
    if (!user) throw new HttpError(404, 'User not found.');
    const role = patch.role === undefined ? user.role : asRole(patch.role);
    const enabled = patch.enabled === undefined ? user.enabled : patch.enabled === true ? true : patch.enabled === false ? false : (() => { throw new HttpError(400, 'enabled must be true or false.'); })();
    const name = patch.name === undefined ? user.name : cleanName(patch.name);
    if (id === actorId && (role !== 'admin' || !enabled)) throw new HttpError(400, 'You cannot demote or disable your own account.');
    if (user.role === 'admin' && user.enabled && (role !== 'admin' || !enabled)) {
      const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from users where role = 'admin' and enabled and id <> ${id}`;
      if (n === 0) throw new HttpError(400, 'At least one enabled admin is required.');
    }
    await tx`update users set name = ${name}, role = ${role}, enabled = ${enabled}, updated_at = now() where id = ${id}`;
    if (passwordHash) await tx`update users set password_hash = ${passwordHash} where id = ${id}`;
    if (passwordHash || !enabled || role !== user.role) await revokeSessions(tx as unknown as Sql, id);
  });
}

export async function deleteUser(sql: Sql, actorId: string, id: string) {
  if (id === actorId) throw new HttpError(400, 'You cannot delete your own account.');
  await sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(7243002)`;
    const [user] = await tx<{ role: Role; enabled: boolean }[]>`select role, enabled from users where id = ${id} for update`;
    if (!user) throw new HttpError(404, 'User not found.');
    if (user.role === 'admin' && user.enabled) {
      const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from users where role = 'admin' and enabled and id <> ${id}`;
      if (n === 0) throw new HttpError(400, 'At least one enabled admin is required.');
    }
    await tx`delete from users where id = ${id}`;
  });
}

/** Own profile: name and (optionally) password. A password change signs out every other session. */
export async function updateProfile(sql: Sql, userId: string, token: string, input: { name?: unknown; currentPassword?: unknown; newPassword?: unknown }) {
  const name = input.name === undefined ? null : cleanName(input.name); // undefined = leave the name as it is
  let hash: string | null = null;
  if (input.newPassword) {
    if ((await hit(sql, 'profile:' + userId)) > 10) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
    const [row] = await sql<{ password_hash: string }[]>`select password_hash from users where id = ${userId}`;
    if (typeof input.currentPassword !== 'string' || !(await verifyPassword(input.currentPassword, row?.password_hash)))
      throw new HttpError(400, 'Current password is incorrect.');
    hash = await hashOrThrow(input.newPassword);
  }
  await sql.begin(async tx => {
    if (name !== null) await tx`update users set name = ${name}, updated_at = now() where id = ${userId}`;
    if (hash) {
      await tx`update users set password_hash = ${hash} where id = ${userId}`;
      await revokeSessions(tx as unknown as Sql, userId, token);
    }
  });
  return { passwordChanged: !!hash };
}
