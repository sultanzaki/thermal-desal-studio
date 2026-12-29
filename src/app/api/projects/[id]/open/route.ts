import { db } from '@/lib/db.ts';
import { json, route } from '@/lib/http.ts';
import { openProject } from '@/lib/projects.ts';

export const POST = route<{ id: string }>(async ({ user, params }) => {
  await openProject(db(), user.id, params.id);
  return json({ ok: true });
});
