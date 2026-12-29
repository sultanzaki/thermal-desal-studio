import { db } from '@/lib/db.ts';
import { json, route } from '@/lib/http.ts';
import { addMember, listMembers } from '@/lib/members.ts';

type P = { id: string };

export const GET = route<P>(async ({ user, params }) => json(await listMembers(db(), user.id, params.id)));

/** POST { email, role } shares the project (owner only). */
export const POST = route<P>(async ({ user, params, body }) => {
  const { email, role } = await body();
  await addMember(db(), user.id, params.id, email, role);
  return json({ ok: true }, 201);
}, { maxBytes: 4096 });
