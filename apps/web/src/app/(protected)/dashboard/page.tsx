import React from 'react';
import { cookies } from 'next/headers';
import { DashboardOverview } from '@/components/dashboard/dashboard-overview';
import { handleHealthRequest } from '@/lib/auth/bff';
import { SESSION_COOKIE_NAME } from '@/lib/auth/cookies';
import {
  extractVerifiedSession,
  verifySessionTokenCached,
} from '@/lib/auth/server-session';
import type { SystemHealthResponse } from '@/lib/auth/types';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  const [sessionResult, healthResult] = await Promise.all([
    verifySessionTokenCached(token),
    handleHealthRequest(),
  ]);

  const initialSession = extractVerifiedSession(sessionResult);
  if (!initialSession) {
    return null;
  }

  const initialHealth =
    'checks' in healthResult.body
      ? (healthResult.body as SystemHealthResponse)
      : null;

  return (
    <DashboardOverview
      initialSession={initialSession}
      initialHealth={initialHealth}
    />
  );
}
