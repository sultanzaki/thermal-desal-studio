import { db } from '@/lib/db.ts';
import { destroySession } from '@/lib/auth.ts';
import { json, route } from '@/lib/http.ts';
import { COOKIE, cookieOptions } from '@/lib/session.ts';

export const POST = route(async ({ token }) => {
  if (token) await destroySession(db(), token);
  const res = json({ ok: true });
  res.cookies.set(COOKIE, '', cookieOptions(0));
  return res;
}, { auth: 'none' });
