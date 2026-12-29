import { db } from '@/lib/db.ts';
import { json, route } from '@/lib/http.ts';
import { createProject, listProjects } from '@/lib/projects.ts';

export const GET = route(async ({ user }) => json({ projects: await listProjects(db(), user.id) }));

export const POST = route(async ({ user, body }) => {
  const { name, data, copyFrom } = await body();
  return json({ id: await createProject(db(), user.id, { name, data, copyFrom }) }, 201);
});
