'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Building2,
  LayoutDashboard,
  Loader2,
  LogOut,
  Server,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BffClientError, bffGetMe, bffLogout } from '@/lib/auth/client';
import type { BffAuthSessionResponse } from '@/lib/auth/types';

interface ProtectedShellProps {
  initialSession: BffAuthSessionResponse;
  children: React.ReactNode;
}

const ROLE_LABELS: Record<string, string> = {
  ORGANIZATION_OWNER: 'Organization Owner',
  ORGANIZATION_ADMIN: 'Organization Admin',
  SRE_RESPONDER: 'SRE Responder',
  SERVICE_OWNER: 'Service Owner',
  VIEWER: 'Viewer',
  PLATFORM_OPERATOR: 'Platform Operator',
};

export function ProtectedShell({
  initialSession,
  children,
}: ProtectedShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);

  const sessionQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: bffGetMe,
    initialData: initialSession,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
  });

  useEffect(() => {
    const err = sessionQuery.error;
    if (
      err instanceof BffClientError &&
      (err.status === 401 || err.status === 403)
    ) {
      void (async () => {
        await bffLogout().catch(() => undefined);
        queryClient.clear();
        router.replace('/login?reason=expired');
        router.refresh();
      })();
    }
  }, [queryClient, router, sessionQuery.error]);

  const session = sessionQuery.data ?? initialSession;

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await bffLogout().catch(() => undefined);
      queryClient.clear();
      router.replace('/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 text-white shadow-sm">
            <Zap className="h-4 w-4" />
          </div>
          <div>
            <Link
              href="/dashboard"
              className="text-base font-bold tracking-tight text-slate-900"
            >
              IncidentIQ
            </Link>
            <div className="text-[11px] font-medium text-slate-500">
              SRE Command Plane
            </div>
          </div>
        </div>

        {/* Active Organization Summary */}
        <div className="border-b border-slate-200 px-4 py-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Building2 className="h-3.5 w-3.5 text-indigo-600" />
            <span className="uppercase tracking-wider">Organization</span>
          </div>
          <div className="mt-1 truncate text-sm font-bold text-slate-900">
            {session.organization.name}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5">
            <Badge variant="secondary" className="text-[10px]">
              {ROLE_LABELS[session.organization.role] ?? session.organization.role}
            </Badge>
            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-indigo-700">
              {session.organization.plan}
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 p-3">
          <Link
            href="/dashboard"
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
              pathname === '/dashboard'
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <LayoutDashboard className="h-4 w-4" />
            Dashboard
          </Link>

          <div className="pt-3">
            <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Upcoming Modules
            </div>
            <div className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-400">
              <span className="flex items-center gap-2.5">
                <Server className="h-4 w-4" />
                Services & Topology
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium">
                Phase 3
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-400">
              <span className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4" />
                Incidents & RCA
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium">
                Phase 4
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-400">
              <span className="flex items-center gap-2.5">
                <Activity className="h-4 w-4" />
                Telemetry & Alerts
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium">
                Phase 5
              </span>
            </div>
          </div>
        </nav>

        {/* User Profile & Sign Out */}
        <div className="border-t border-slate-200 p-4">
          <div className="truncate text-sm font-semibold text-slate-900">
            {session.user.fullName}
          </div>
          <div className="truncate text-xs text-slate-500">
            {session.user.email}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSignOut}
            disabled={signingOut}
            className="mt-3 w-full justify-center gap-1.5 text-slate-700"
          >
            {signingOut ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOut className="h-3.5 w-3.5" />
            )}
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="flex items-center gap-2 lg:hidden"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <Zap className="h-4 w-4" />
              </div>
              <span className="font-bold text-slate-900">IncidentIQ</span>
            </Link>
            <div className="hidden items-center gap-2 text-xs font-medium text-emerald-700 sm:flex">
              <ShieldCheck className="h-4 w-4" />
              <span>Authenticated Tenant Session</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <div className="text-xs font-semibold text-slate-900">
                {session.user.fullName} · {session.organization.name}
              </div>
              <div className="text-[11px] text-slate-500">
                {session.user.email} (
                {ROLE_LABELS[session.organization.role] ??
                  session.organization.role}
                )
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSignOut}
              disabled={signingOut}
              className="gap-1.5 lg:hidden"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
