import { NextResponse, type NextRequest } from 'next/server';
import { db } from './db.ts';
import { HttpError, type SessionUser } from './auth.ts';
import { COOKIE } from './session.ts';
import { sessionUser } from './auth.ts';

export const json = (data: unknown, status = 200, headers?: HeadersInit) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store', ...headers } });

export function clientIp(req: NextRequest): string {
  return req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

/** CSRF defence: browsers always send Origin on non-GET requests; it must match our host. */
export function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  let ok = false;
  try { ok = !!origin && new URL(origin).host === host; } catch { /* invalid origin */ }
  if (!ok) throw new HttpError(403, 'Request rejected.');
}

export async function readJson(req: NextRequest, maxBytes = 2_500_000): Promise<Record<string, unknown>> {
  if (!req.headers.get('content-type')?.startsWith('application/json')) throw new HttpError(415, 'Expected JSON.');
  const length = Number(req.headers.get('content-length') ?? 0);
  if (length > maxBytes) throw new HttpError(413, 'Request too large.');
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, 'Request too large.');
  try {
    const body = JSON.parse(text);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch { throw new HttpError(400, 'Invalid JSON.'); }
}

type Ctx<P> = { params: Promise<P> };
interface Options { auth?: 'user' | 'admin' | 'none'; maxBytes?: number }
interface Args<P> { req: NextRequest; user: SessionUser; params: P; token: string; body: () => Promise<Record<string, unknown>> }

/** Route wrapper: same-origin check on mutations, authentication, role check, uniform errors. */
export function route<P = Record<string, never>>(handler: (a: Args<P>) => Promise<Response>, { auth = 'user', maxBytes }: Options = {}) {
  return async (req: NextRequest, ctx: Ctx<P>): Promise<Response> => {
    try {
      if (!['GET', 'HEAD'].includes(req.method)) assertSameOrigin(req);
      const token = req.cookies.get(COOKIE)?.value ?? '';
      let user = null as SessionUser | null;
      if (auth !== 'none') {
        user = await sessionUser(db(), token);
        if (!user) throw new HttpError(401, 'Your session has expired. Sign in again.');
        if (auth === 'admin' && user.role !== 'admin') throw new HttpError(403, 'Administrator access required.');
      }
      return await handler({ req, user: user as SessionUser, params: (await ctx.params) as P, token, body: () => readJson(req, maxBytes) });
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error('[api]', req.method, req.nextUrl.pathname, e);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  };
}
