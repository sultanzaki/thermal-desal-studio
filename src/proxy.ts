import { NextResponse, type NextRequest } from 'next/server';

/** Cheap gate only: pages need a session cookie. Real validation happens server-side in layouts and API routes. */
export function proxy(req: NextRequest) {
  if (!req.cookies.has('ro_session')) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ['/projects/:path*', '/profile', '/admin/:path*'] };
