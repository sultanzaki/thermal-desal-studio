import { db } from '@/lib/db.ts';
import { json, route } from '@/lib/http.ts';
import { deleteUser, updateUser } from '@/lib/users.ts';

type P = { id: string };

export const PATCH = route<P>(async ({ user, params, body }) => {
  const { name, role, enabled, password } = await body();
  await updateUser(db(), user.id, params.id, { name, role, enabled, password });
  return json({ ok: true });
}, { auth: 'admin', maxBytes: 4096 });

export const DELETE = route<P>(async ({ user, params }) => {
  await deleteUser(db(), user.id, params.id);
  return json({ ok: true });
}, { auth: 'admin' });
