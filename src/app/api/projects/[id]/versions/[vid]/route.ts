import { db } from '@/lib/db.ts';
import { json, route } from '@/lib/http.ts';
import { getProject } from '@/lib/projects.ts';
import { requireRole } from '@/lib/access.ts';
import { deleteVersion, getVersion } from '@/lib/versions.ts';

type P = { id: string; vid: string };

export const GET = route<P>(async ({ user, params }) => {
  await getProject(db(), user.id, params.id);
  return json({ version: await getVersion(db(), params.id, params.vid) });
});

export const DELETE = route<P>(async ({ user, params }) => {
  await requireRole(db(), user.id, params.id, 'editor');
  await deleteVersion(db(), params.id, params.vid);
  return json({ ok: true });
});
