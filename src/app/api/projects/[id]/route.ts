import { db } from '@/lib/db.ts';
import { HttpError } from '@/lib/auth.ts';
import { json, route } from '@/lib/http.ts';
import { deleteProject, getProject, renameProject, saveProject } from '@/lib/projects.ts';

type P = { id: string };

export const GET = route<P>(async ({ user, params }) => json({ project: await getProject(db(), user.id, params.id) }));

/** PUT { revision, data } saves the document; PATCH { name } renames. */
export const PUT = route<P>(async ({ user, params, body }) => {
  const { revision, data } = await body();
  return json(await saveProject(db(), user.id, params.id, revision, data));
});

export const PATCH = route<P>(async ({ user, params, body }) => {
  const { name } = await body();
  if (name === undefined) throw new HttpError(400, 'Nothing to update.');
  await renameProject(db(), user.id, params.id, name);
  return json({ ok: true });
});

export const DELETE = route<P>(async ({ user, params }) => {
  await deleteProject(db(), user.id, params.id);
  return json({ ok: true });
});
