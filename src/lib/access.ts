import type { Sql } from './db.ts';
import { HttpError } from './auth.ts';

export type Role = 'owner' | 'editor' | 'viewer';
const RANK: Record<Role, number> = { viewer: 1, editor: 2, owner: 3 };
const looksLikeId = (id: string) => /^[0-9a-f-]{36}$/.test(id);

/** The caller's role on a project, or null when they have no access at all. */
export async function projectRole(sql: Sql, userId: string, projectId: string): Promise<Role | null> {
  if (!looksLikeId(projectId)) return null;
  const [row] = await sql<{ role: Role }[]>`
    select case when p.user_id = ${userId} then 'owner' else m.role end as role
    from projects p left join project_members m on m.project_id = p.id and m.user_id = ${userId}
    where p.id = ${projectId} and (p.user_id = ${userId} or m.user_id is not null)`;
  return row?.role ?? null;
}

/**
 * The single permission gate. No access → 404 (a project you cannot see does not exist for you);
 * not enough access → 403 with a plain explanation.
 */
export async function requireRole(sql: Sql, userId: string, projectId: string, min: Role): Promise<Role> {
  const role = await projectRole(sql, userId, projectId);
  if (!role) throw new HttpError(404, 'Project not found.');
  if (RANK[role] < RANK[min]) throw new HttpError(403, min === 'owner' ? 'Only the owner can do this.' : 'You can view this project but not change it.');
  return role;
}
