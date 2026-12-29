import { createHash, randomBytes } from 'node:crypto';
import type { Sql } from './db.ts';
import { hashPassword, verifyPassword } from './password.ts';

export type Role = 'admin' | 'user';
export interface SessionUser { id: string; email: string; name: string; role: Role }
/** Administrators have every feature; other users have what an administrator granted. */
/** Where a signed-in user lands: the first part of the app they may use. */
export const homePath = (_u?: unknown) => '/projects';

export const SESSION_HOURS = 12;
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
export const normalizeEmail = (value: unknown) => String(value ?? '').trim().toLowerCase();
export const isEmail = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const WINDOW_MS = 15 * 60 * 1000;

/** Atomic counter shared by all server instances. Returns the new count. */
export async function hit(sql: Sql, key: string, now = Date.now()): Promise<number> {
  const hashed = sha256(key);
  const fresh = new Date(now + WINDOW_MS), at = new Date(now);
  const [row] = await sql`
    insert into login_attempts (key, count, expires_at) values (${hashed}, 1, ${fresh})
    on conflict (key) do update set
      count = case when login_attempts.expires_at <= ${at} then 1 else login_attempts.count + 1 end,
      expires_at = case when login_attempts.expires_at <= ${at} then ${fresh} else login_attempts.expires_at end
    returning count`;
  return Number(row.count);
}
export const clearHits = (sql: Sql, key: string) => sql`delete from login_attempts where key = ${sha256(key)}`;

export type LoginResult =
  | { ok: true; token: string; user: SessionUser }
  | { ok: false; status: 401 | 429 };

export async function login(sql: Sql, emailInput: string, password: string, ip: string, now = Date.now()): Promise<LoginResult> {
  const email = normalizeEmail(emailInput);
  if ((await hit(sql, 'ip:' + ip, now)) > 30 || (await hit(sql, 'email:' + email, now)) > 10) return { ok: false, status: 429 };
  const [user] = await sql<{ id: string; email: string; name: string; role: Role; password_hash: string; enabled: boolean}[]>`
    select id, email, name, role, password_hash, enabled from users where email = ${email}`;
  const valid = await verifyPassword(password, user?.password_hash);
  if (!valid || !user?.enabled) return { ok: false, status: 401 };
  await clearHits(sql, 'email:' + email);
  const token = await createSession(sql, user.id, now);
  // Opportunistic cleanup keeps tables small without a cron job.
  await sql`delete from sessions where expires_at <= ${new Date(now)}`;
  await sql`delete from login_attempts where expires_at <= ${new Date(now)}`;
  return { ok: true, token, user: { id: user.id, email: user.email, name: user.name, role: user.role } };
}

export async function createSession(sql: Sql, userId: string, now = Date.now()): Promise<string> {
  const token = randomBytes(32).toString('hex');
  await sql`insert into sessions (token_hash, user_id, expires_at) values (${sha256(token)}, ${userId}, ${new Date(now + SESSION_HOURS * 3600e3)})`;
  return token;
}

export async function sessionUser(sql: Sql, token: string | undefined, now = Date.now()): Promise<SessionUser | null> {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const [row] = await sql<{ id: string; email: string; name: string; role: Role; expires_at: Date}[]>`
    select u.id, u.email, u.name, u.role, s.expires_at
    from sessions s join users u on u.id = s.user_id
    where s.token_hash = ${sha256(token)} and s.expires_at > ${new Date(now)} and u.enabled`;
  if (!row) return null;
  // Sliding expiry: renew once half of the lifetime has passed.
  if (row.expires_at.getTime() - now < SESSION_HOURS * 1800e3)
    await sql`update sessions set expires_at = ${new Date(now + SESSION_HOURS * 3600e3)} where token_hash = ${sha256(token)}`;
  return { id: row.id, email: row.email, name: row.name, role: row.role };
}

export const destroySession = (sql: Sql, token: string) => sql`delete from sessions where token_hash = ${sha256(token)}`;
export const revokeSessions = (sql: Sql, userId: string, exceptToken?: string) =>
  sql`delete from sessions where user_id = ${userId} and token_hash <> ${exceptToken ? sha256(exceptToken) : ''}`;

/** First admin. Only possible while the users table is empty; serialized by an advisory lock. */
export async function setupFirstAdmin(sql: Sql, input: { email: string; password: string; name?: string }) {
  const email = normalizeEmail(input.email);
  if (!isEmail(email)) throw new HttpError(400, 'Enter a valid email address.');
  let hash: string;
  try { hash = await hashPassword(input.password); } catch (e) { throw new HttpError(400, (e as Error).message); }
  const name = String(input.name ?? '').trim().slice(0, 80);
  return sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(7243001)`;
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from users`;
    if (n > 0) throw new HttpError(409, 'Setup is locked. An account already exists.');
    const [row] = await tx<{ id: string }[]>`insert into users (email, name, password_hash, role) values (${email}, ${name}, ${hash}, 'admin') returning id`;
    return row.id;
  });
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
