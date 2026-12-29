import type { Sql } from './db.ts';
import { HttpError } from './auth.ts';
import { cleanProjectName, getProject, validateProjectData, type ProjectData } from './projects.ts';
import { requireRole } from './access.ts';

export type VersionReason = 'auto' | 'close' | 'manual' | 'restore';
export interface VersionSummary { id: string; revision: number; name: string; reason: VersionReason; label: string | null; created_at: Date; author: string | null }

/** An automatic snapshot is taken at most this often (autosave runs every 20 s; we do not want 4 versions a minute). */
export const AUTO_INTERVAL_MINUTES = 10;
/** Automatic and on-close versions beyond this many (oldest first) are pruned. Manual and pre-restore versions are kept. */
export const MAX_AUTOMATIC_VERSIONS = 40;

const uuid = (id: string) => { if (!/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(404, 'Version not found.'); return id; };

/** Records the project's current state, unless nothing changed since the latest version (manual versions always record). */
export async function snapshot(sql: Sql, project: { id: string; revision: number; name: string; data: ProjectData }, userId: string, reason: VersionReason, label: string | null = null, minIntervalMinutes = 0): Promise<boolean> {
  if (reason !== 'manual') {
    const [latest] = await sql<{ same: boolean; recent: boolean }[]>`
      select data = ${sql.json(project.data as never)} as same, created_at > now() - make_interval(mins => ${minIntervalMinutes}) as recent
      from project_versions where project_id = ${project.id} order by created_at desc limit 1`;
    if (latest?.same) return false;
    if (latest?.recent && minIntervalMinutes > 0) return false;
  }
  await sql`insert into project_versions (project_id, revision, name, data, reason, label, created_by)
            values (${project.id}, ${project.revision}, ${project.name}, ${sql.json(project.data as never)}, ${reason}, ${label}, ${userId})`;
  await sql`delete from project_versions where id in (
              select id from project_versions where project_id = ${project.id} and reason in ('auto', 'close')
              order by created_at desc offset ${MAX_AUTOMATIC_VERSIONS})`;
  return true;
}

export const listVersions = (sql: Sql, projectId: string) => sql<VersionSummary[]>`
  select v.id, v.revision, v.name, v.reason, v.label, v.created_at, coalesce(nullif(u.name, ''), u.email) as author
  from project_versions v left join users u on u.id = v.created_by
  where v.project_id = ${projectId} order by v.created_at desc`;

export async function getVersion(sql: Sql, projectId: string, versionId: string) {
  const [row] = await sql<(VersionSummary & { data: ProjectData })[]>`
    select v.id, v.revision, v.name, v.reason, v.label, v.created_at, v.data, coalesce(nullif(u.name, ''), u.email) as author
    from project_versions v left join users u on u.id = v.created_by
    where v.project_id = ${projectId} and v.id = ${uuid(versionId)}`;
  if (!row) throw new HttpError(404, 'Version not found.');
  return row;
}

/** Saves the project as it is right now under a name the user can find later. */
export async function createManualVersion(sql: Sql, userId: string, projectId: string, labelInput: unknown) {
  const label = String(labelInput ?? '').trim();
  if (!label || label.length > 80) throw new HttpError(400, 'Name the version in 1–80 characters.');
  await requireRole(sql, userId, projectId, 'editor');
  const project = await getProject(sql, userId, projectId);
  await snapshot(sql, project, userId, 'manual', label);
}

/**
 * Puts an earlier version back as the current project. The state being replaced is first stored as a
 * "restore" version, so a restore can itself be undone.
 */
export async function restoreVersion(sql: Sql, userId: string, projectId: string, versionId: string) {
  return sql.begin(async tx => {
    const t = tx as unknown as Sql;
    await requireRole(t, userId, projectId, 'editor');
    const project = await getProject(t, userId, projectId);
    const version = await getVersion(t, projectId, versionId);
    const data = validateProjectData(version.data);
    const name = cleanProjectName(data.config.name);
    await snapshot(t, project, userId, 'restore', `Before restoring “${version.label ?? version.name}”`);
    const [row] = await t<{ revision: number }[]>`
      update projects set data = ${t.json(data as never)}, name = ${name}, revision = revision + 1, updated_at = now()
      where id = ${projectId} returning revision`;
    return { revision: row.revision, name };
  });
}

export async function deleteVersion(sql: Sql, projectId: string, versionId: string) {
  const rows = await sql`delete from project_versions where project_id = ${projectId} and id = ${uuid(versionId)} and reason in ('manual', 'restore') returning id`;
  if (!rows.length) throw new HttpError(404, 'Only named versions can be deleted.');
}
