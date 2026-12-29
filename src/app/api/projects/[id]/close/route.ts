import { db } from '@/lib/db.ts';
import { json, route } from '@/lib/http.ts';
import { closeProject } from '@/lib/projects.ts';

/** POST {} closes; POST { revision, data } saves the final state and closes atomically. */
export const POST = route<{ id: string }>(async ({ user, params, req }) => {
  const text = await req.text();
  let save: { revision: unknown; data: unknown } | undefined;
  if (text) { const b = JSON.parse(text); if (b && b.data !== undefined) save = { revision: b.revision, data: b.data }; }
  const result = await closeProject(db(), user.id, params.id, save);
  return json({ ok: true, revision: result?.revision });
});
