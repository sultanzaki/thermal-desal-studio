import { cache } from 'react';
import { cookies } from 'next/headers';
import { db } from './db.ts';
import { SESSION_HOURS, sessionUser, type SessionUser } from './auth.ts';

export const COOKIE = 'ro_session';

export const cookieOptions = (maxAge = SESSION_HOURS * 3600) => ({
  httpOnly: true,
  // Browsers drop Secure cookies on plain http. Serve over HTTPS; COOKIE_SECURE=false is only for a trial over http.
  secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false',
  sameSite: 'lax' as const,
  path: '/',
  maxAge,
});

export async function getToken(): Promise<string | undefined> {
  return (await cookies()).get(COOKIE)?.value;
}

/** Current signed-in user for this request (deduplicated per request), or null. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => sessionUser(db(), await getToken()));
