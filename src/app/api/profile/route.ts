import { db } from '@/lib/db.ts';
import { json, route } from '@/lib/http.ts';
import { updateProfile } from '@/lib/users.ts';
import { COOKIE, cookieOptions } from '@/lib/session.ts';

export const GET = route(async ({ user }) => json({ user }));

export const POST = route(async ({ user, token, body }) => {
  const { name, currentPassword, newPassword } = await body();
  const result = await updateProfile(db(), user.id, token, { name, currentPassword, newPassword });
  const res = json({ ok: true, ...result });
  res.cookies.set(COOKIE, token, cookieOptions());
  return res;
}, { maxBytes: 4096 });
