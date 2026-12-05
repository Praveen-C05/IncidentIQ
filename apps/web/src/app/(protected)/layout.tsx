import React from 'react';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ProtectedShell } from '@/components/auth/protected-shell';
import { SessionExpiredRedirect } from '@/components/auth/session-expired-redirect';
import { SESSION_COOKIE_NAME } from '@/lib/auth/cookies';
import {
  extractVerifiedSession,
  verifySessionTokenCached,
} from '@/lib/auth/server-session';
import type { ApiErrorEnvelope } from '@/lib/auth/types';

export const dynamic = 'force-dynamic';

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!sessionToken) {
    redirect('/login');
  }

  // Real authorization boundary: verify the HttpOnly cookie against backend /api/v1/auth/me.
  const verification = await verifySessionTokenCached(sessionToken);

  if (verification.status === 401 || verification.status === 403) {
    return <SessionExpiredRedirect reason="expired" />;
  }

  const session = extractVerifiedSession(verification);
  if (!session) {
    const err = verification.body as ApiErrorEnvelope;
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">
            Authentication Service Unavailable
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {err?.error?.message ??
              'Unable to verify your session with the backend API.'}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <a
              href="/dashboard"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition"
            >
              Retry Verification
            </a>
            <Link
              href="/login"
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <ProtectedShell initialSession={session}>{children}</ProtectedShell>;
}
