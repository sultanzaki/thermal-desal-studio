import { db } from '@/lib/db.ts';
import { login } from '@/lib/auth.ts';
import { clientIp, json, route } from '@/lib/http.ts';
import { COOKIE, cookieOptions } from '@/lib/session.ts';

export const POST = route(async ({ req, body }) => {
  const { email, password } = await body();
  if (typeof email !== 'string' || typeof password !== 'string' || email.length > 254 || password.length > 256 || !email || !password)
    return json({ error: 'Enter your email and password.' }, 400);
  const result = await login(db(), email, password, clientIp(req));
  if (!result.ok) return json({ error: result.status === 429 ? 'Too many attempts. Try again in 15 minutes.' : 'Email or password is incorrect.' }, result.status);
  const res = json({ user: result.user });
  res.cookies.set(COOKIE, result.token, cookieOptions());
  return res;
}, { auth: 'none', maxBytes: 4096 });
