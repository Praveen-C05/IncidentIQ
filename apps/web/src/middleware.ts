import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME } from './lib/auth/cookies';
import { decideMiddlewareRedirect } from './lib/auth/redirects';

/**
 * Navigation hint middleware only.
 * Cookie presence is NOT treated as an authorization boundary — the protected
 * server layout (`src/app/(protected)/layout.tsx`) validates the JWT against
 * backend `/api/v1/auth/me` before rendering protected content.
 */
export function middleware(request: NextRequest) {
  const hasSessionCookie = Boolean(
    request.cookies.get(SESSION_COOKIE_NAME)?.value,
  );
  const decision = decideMiddlewareRedirect(
    request.nextUrl.pathname,
    request.nextUrl.searchParams,
    hasSessionCookie,
  );

  if (decision.redirectTo) {
    return NextResponse.redirect(new URL(decision.redirectTo, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/login', '/register'],
};
