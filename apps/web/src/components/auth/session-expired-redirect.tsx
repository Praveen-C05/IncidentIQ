'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { bffLogout } from '@/lib/auth/client';

/**
 * Clears stale HttpOnly session cookies through the BFF logout endpoint
 * when server verification fails with 401/403, then redirects cleanly to /login.
 */
export function SessionExpiredRedirect({
  reason = 'expired',
}: {
  reason?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    let active = true;

    async function clearAndRedirect() {
      await bffLogout().catch(() => undefined);
      queryClient.clear();
      if (active) {
        router.replace(`/login?reason=${encodeURIComponent(reason)}`);
        router.refresh();
      }
    }

    void clearAndRedirect();

    return () => {
      active = false;
    };
  }, [queryClient, reason, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 text-sm font-medium text-slate-700 shadow-sm">
        <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
        <span>Verifying session status and redirecting to sign in...</span>
      </div>
    </div>
  );
}
