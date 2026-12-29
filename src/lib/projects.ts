import type { Sql } from './db.ts';
import { HttpError } from './auth.ts';
import { AUTO_INTERVAL_MINUTES, snapshot } from './versions.ts';
import { requireRole, type Role } from './access.ts';
import { DEFAULT_CONFIG, normalizeConfig, validateConfig, type StudioConfig } from '../studio/model.ts';

export const MAX_PROJECT_BYTES = 2_000_000;
export const MAX_PROJECTS_PER_USER = 200;

export interface ProjectData { schema: 1; config: StudioConfig; [k: string]: unknown }
export interface ProjectSummary { id: string; name: string; status: 'open' | 'closed'; revision: number; opened_at: Date | null; closed_at: Date | null; created_at: Date; updated_at: Date; process: string | null; capacity: number | null; effects: number | null; role: Role; owner: string }
export interface Project extends Omit<ProjectSummary, 'process' | 'capacity' | 'effects' | 'role' | 'owner'> { data: ProjectData; role: Role; owner: string }

export function defaultProjectData(name: string): ProjectData {
  const config = structuredClone(DEFAULT_CONFIG);
  config.name = name;
  return { schema: 1, config: normalizeConfig(config) } as ProjectData;
}

export function cleanProjectName(value: unknown): string {
  const name = String(value ?? '').trim();
  if (!name || name.length > 80) throw new HttpError(400, 'Use a project name of 1–80 characters.');
  return name;
}

/** Throws HttpError(400/413) unless `data` is a project document the engine accepts. */
export function validateProjectData(data: unknown): ProjectData {
  if (!data || typeof data !== 'object' || (data as ProjectData).schema !== 1) throw new HttpError(400, 'Unsupported project format.');
  const d = data as ProjectData;
  if (JSON.stringify(d).length > MAX_PROJECT_BYTES) throw new HttpError(413, 'Project is too large.');
  try { validateConfig(d.config); } catch (e) { throw new HttpError(400, (e as Error).message); }
  return d;
}

const summary = (sql: Sql, userId: string) => sql<ProjectSummary[]>`
  select p.id, p.name, p.status, p.revision, p.opened_at, p.closed_at, p.created_at, p.updated_at,
         p.data->'config'->>'process' as process, (p.data->'config'->(p.data->'config'->>'process')->>'capacity')::float8 as capacity,
         coalesce(p.data->'config'->(p.data->'config'->>'process')->>'effects', p.data->'config'->(p.data->'config'->>'process')->>'stages')::int as effects,
         case when p.user_id = ${userId} then 'owner' else m.role end as role,
         coalesce(nullif(o.name, ''), o.email) as owner
  from projects p
  join users o on o.id = p.user_id
  left join project_members m on m.project_id = p.id and m.user_id = ${userId}
  where p.user_id = ${userId} or m.user_id is not null
  order by p.updated_at desc`;
export const listProjects = summary;

/** The project, if the caller owns it or it is shared with them (`role` says which). */
export async function getProject(sql: Sql, userId: string, id: string): Promise<Project> {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(404, 'Project not found.');
  const [row] = await sql<Project[]>`
    select p.id, p.name, p.status, p.revision, p.opened_at, p.closed_at, p.created_at, p.updated_at, p.data,
           case when p.user_id = ${userId} then 'owner' else m.role end as role,
           coalesce(nullif(o.name, ''), o.email) as owner
    from projects p join users o on o.id = p.user_id
    left join project_members m on m.project_id = p.id and m.user_id = ${userId}
    where p.id = ${id} and (p.user_id = ${userId} or m.user_id is not null)`;
  if (!row) throw new HttpError(404, 'Project not found.');
  return row;
}

export async function createProject(sql: Sql, userId: string, input: { name: unknown; data?: unknown; copyFrom?: unknown }): Promise<string> {
  const name = cleanProjectName(input.name);
  let data: ProjectData;
  if (typeof input.copyFrom === 'string') data = structuredClone((await getProject(sql, userId, input.copyFrom)).data);
  else if (input.data !== undefined) data = validateProjectData(input.data);
  else data = defaultProjectData(name);
  data.config.name = name;
  return sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(hashtext(${userId}))`;
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from projects where user_id = ${userId}`;
    if (n >= MAX_PROJECTS_PER_USER) throw new HttpError(400, `Project limit reached (${MAX_PROJECTS_PER_USER}). Delete old projects first.`);
    const [row] = await tx<{ id: string }[]>`insert into projects (user_id, name, data) values (${userId}, ${name}, ${tx.json(data as never)}) returning id`;
    return row.id;
  });
}

/** Optimistic concurrency: fails with 409 if the project changed since `revision` was read. */
export async function saveProject(sql: Sql, userId: string, id: string, revision: unknown, dataInput: unknown): Promise<{ revision: number; updated_at: Date; name: string }> {
  await requireRole(sql, userId, id, 'editor');   // permission first: the answer must not depend on what was sent
  if (!Number.isSafeInteger(revision) || (revision as number) < 0) throw new HttpError(400, 'Invalid revision.');
  const data = validateProjectData(dataInput);
  const name = cleanProjectName(data.config.name);
  const [row] = await sql<{ revision: number; updated_at: Date; name: string }[]>`
    update projects set data = ${sql.json(data as never)}, name = ${name}, revision = revision + 1, updated_at = now()
    where id = ${id} and revision = ${revision as number}
    returning revision, updated_at, name`;
  if (row) {
    await snapshot(sql, { id, revision: row.revision, name: row.name, data }, userId, 'auto', null, AUTO_INTERVAL_MINUTES);
    return row;
  }
  throw new HttpError(409, 'This project was changed by someone else or in another tab. Reload to see the latest version; your edits stay on screen until you do.');
}

export async function renameProject(sql: Sql, userId: string, id: string, nameInput: unknown) {
  const name = cleanProjectName(nameInput);
  await requireRole(sql, userId, id, 'owner');
  await sql`update projects set name = ${name}, data = jsonb_set(data, '{config,name}', to_jsonb(${name}::text)), revision = revision + 1, updated_at = now() where id = ${id}`;
}

export async function deleteProject(sql: Sql, userId: string, id: string) {
  await requireRole(sql, userId, id, 'owner');
  await sql`delete from projects where id = ${id}`;
}

export async function openProject(sql: Sql, userId: string, id: string) {
  const role = await requireRole(sql, userId, id, 'viewer');
  // "In progress / Closed" is the owner's own bookkeeping; collaborators opening a shared project do not change it.
  if (role === 'owner') await sql`update projects set status = 'open', opened_at = now() where id = ${id}`;
}

/** Close the project, optionally saving the final state in the same transaction. */
export async function closeProject(sql: Sql, userId: string, id: string, save?: { revision: unknown; data: unknown }) {
  return sql.begin(async tx => {
    let result: { revision: number } | null = null;
    if (save) result = await saveProject(tx as unknown as Sql, userId, id, save.revision, save.data);
    const role = await requireRole(tx as unknown as Sql, userId, id, 'viewer');
    if (role === 'owner') await tx`update projects set status = 'closed', closed_at = now() where id = ${id}`;
    // Closing is a natural checkpoint: keep the final state unless it already is the latest version.
    await snapshot(tx as unknown as Sql, await getProject(tx as unknown as Sql, userId, id), userId, 'close');
    return result;
  });
}
