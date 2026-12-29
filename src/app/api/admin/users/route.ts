import { db } from '@/lib/db.ts';
import { json, route } from '@/lib/http.ts';
import { createUser, listUsers } from '@/lib/users.ts';

export const GET = route(async () => json({ users: await listUsers(db()) }), { auth: 'admin' });

export const POST = route(async ({ body }) => {
  const { email, name, password, role } = await body();
  return json({ id: await createUser(db(), { email, name, password, role }) }, 201);
}, { auth: 'admin', maxBytes: 4096 });
