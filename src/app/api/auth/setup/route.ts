import { timingSafeEqual } from 'node:crypto';
import { db } from '@/lib/db.ts';
import { HttpError, hit, setupFirstAdmin, sha256 } from '@/lib/auth.ts';
import { clientIp, json, route } from '@/lib/http.ts';

export const POST = route(async ({ req, body }) => {
  const secret = process.env.SETUP_TOKEN ?? '';
  if (secret.length < 32) throw new HttpError(403, 'Setup is disabled. Set SETUP_TOKEN (32+ characters) on the server first.');
  if ((await hit(db(), 'setup:' + clientIp(req))) > 10) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
  const { token, email, password, name } = await body();
  const given = Buffer.from(sha256(String(token ?? '')), 'hex'), want = Buffer.from(sha256(secret), 'hex');
  if (!timingSafeEqual(given, want)) throw new HttpError(403, 'Setup code is incorrect.');
  await setupFirstAdmin(db(), { email: String(email ?? ''), password: String(password ?? ''), name: String(name ?? '') });
  return json({ ok: true }, 201);
}, { auth: 'none', maxBytes: 4096 });
