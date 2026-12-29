import { db } from '@/lib/db.ts';
import { json, route } from '@/lib/http.ts';
import { changeRole, removeMember } from '@/lib/members.ts';

type P = { id: string; uid: string };

export const PATCH = route<P>(async ({ user, params, body }) => {
  const { role } = await body();
  await changeRole(db(), user.id, params.id, params.uid, role);
  return json({ ok: true });
}, { maxBytes: 4096 });

export const DELETE = route<P>(async ({ user, params }) => {
  await removeMember(db(), user.id, params.id, params.uid);
  return json({ ok: true });
});
