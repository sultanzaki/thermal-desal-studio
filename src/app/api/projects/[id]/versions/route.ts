import { db } from '@/lib/db.ts';
import { json, route } from '@/lib/http.ts';
import { getProject } from '@/lib/projects.ts';
import { createManualVersion, listVersions } from '@/lib/versions.ts';

type P = { id: string };

export const GET = route<P>(async ({ user, params }) => {
  await getProject(db(), user.id, params.id); // 404 unless it is yours
  return json({ versions: await listVersions(db(), params.id) });
});

/** POST { label } stores the project as it is now as a named version. */
export const POST = route<P>(async ({ user, params, body }) => {
  const { label } = await body();
  await createManualVersion(db(), user.id, params.id, label);
  return json({ ok: true }, 201);
}, { maxBytes: 4096 });
