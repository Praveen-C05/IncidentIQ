import { cache } from 'react';
import { verifySessionTokenWithBackend, type BffResult } from './bff';
import type { ApiErrorEnvelope, BffAuthSessionResponse } from './types';

/**
 * Deduplicates backend `/api/v1/auth/me` verification across Server Components
 * (e.g., `(protected)/layout.tsx` and `(protected)/dashboard/page.tsx`) within a single render pass.
 */
export const verifySessionTokenCached = cache(
  async (
    token: string | null | undefined,
  ): Promise<BffResult<BffAuthSessionResponse | ApiErrorEnvelope>> => {
    return verifySessionTokenWithBackend(token);
  },
);

/**
 * Safely extracts a verified session payload only when verification succeeded with HTTP 200.
 */
export function extractVerifiedSession(
  result: BffResult<BffAuthSessionResponse | ApiErrorEnvelope> | null | undefined,
): BffAuthSessionResponse | null {
  if (!result || result.status !== 200 || !result.body || typeof result.body !== 'object') {
    return null;
  }
  const candidate = result.body as Partial<BffAuthSessionResponse>;
  if (!candidate.user || !candidate.organization) {
    return null;
  }
  return {
    user: candidate.user,
    organization: candidate.organization,
  };
}
