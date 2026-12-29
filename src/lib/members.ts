import type { Sql } from './db.ts';
import { HttpError, isEmail, normalizeEmail } from './auth.ts';
import { requireRole, type Role } from './access.ts';

export interface Member { user_id: string; email: string; name: string; role: 'editor' | 'viewer' | 'owner'; created_at: Date }
export const MAX_MEMBERS = 50;
const asRole = (v: unknown): 'editor' | 'viewer' => { if (v !== 'editor' && v !== 'viewer') throw new HttpError(400, 'Choose Editor or Viewer.'); return v; };

/** Everyone with access, owner first. Anyone who can open the project may see who else can. */
export async function listMembers(sql: Sql, userId: string, projectId: string): Promise<{ members: Member[]; you: Role }> {
  const you = await requireRole(sql, userId, projectId, 'viewer');
  const members = await sql<Member[]>`
    select u.id as user_id, u.email, u.name, 'owner' as role, p.created_at from projects p join users u on u.id = p.user_id where p.id = ${projectId}
    union all
    select u.id, u.email, u.name, m.role, m.created_at from project_members m join users u on u.id = m.user_id where m.project_id = ${projectId}
    order by 5`;
  return { members: members.sort((a, b) => (a.role === 'owner' ? -1 : b.role === 'owner' ? 1 : 0)), you };
}

/** Owner shares the project with an existing, enabled account. Sharing again just updates the role. */
export async function addMember(sql: Sql, ownerId: string, projectId: string, emailInput: unknown, roleInput: unknown) {
  await requireRole(sql, ownerId, projectId, 'owner');
  const email = normalizeEmail(emailInput), role = asRole(roleInput);
  if (!isEmail(email)) throw new HttpError(400, 'Enter a valid email address.');
  const [target] = await sql<{ id: string; enabled: boolean }[]>`select id, enabled from users where email = ${email}`;
  if (!target || !target.enabled) throw new HttpError(404, 'No active account uses that email. Ask an administrator to add the person first.');
  if (target.id === ownerId) throw new HttpError(400, 'You already own this project.');
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from project_members where project_id = ${projectId} and user_id <> ${target.id}`;
  if (n >= MAX_MEMBERS) throw new HttpError(400, `A project can be shared with at most ${MAX_MEMBERS} people.`);
  await sql`insert into project_members (project_id, user_id, role, added_by) values (${projectId}, ${target.id}, ${role}, ${ownerId})
            on conflict (project_id, user_id) do update set role = excluded.role`;
}

export async function changeRole(sql: Sql, ownerId: string, projectId: string, memberId: string, roleInput: unknown) {
  await requireRole(sql, ownerId, projectId, 'owner');
  const rows = await sql`update project_members set role = ${asRole(roleInput)} where project_id = ${projectId} and user_id = ${memberId} returning user_id`;
  if (!rows.length) throw new HttpError(404, 'That person does not have access.');
}

/** The owner removes someone, or a member removes themselves ("leave project"). */
export async function removeMember(sql: Sql, actorId: string, projectId: string, memberId: string) {
  const role = await requireRole(sql, actorId, projectId, 'viewer');
  if (actorId !== memberId && role !== 'owner') throw new HttpError(403, 'Only the owner can remove other people.');
  const rows = await sql`delete from project_members where project_id = ${projectId} and user_id = ${memberId} returning user_id`;
  if (!rows.length) throw new HttpError(404, 'That person does not have access.');
}
