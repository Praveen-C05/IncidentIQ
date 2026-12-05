'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  Building2,
  CheckCircle2,
  Database,
  Mail,
  RefreshCw,
  Server,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { bffGetHealth, bffGetMe } from '@/lib/auth/client';
import type {
  BffAuthSessionResponse,
  SystemHealthResponse,
} from '@/lib/auth/types';

interface DashboardOverviewProps {
  initialSession: BffAuthSessionResponse;
  initialHealth: SystemHealthResponse | null;
}

export function DashboardOverview({
  initialSession,
  initialHealth,
}: DashboardOverviewProps) {
  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: bffGetMe,
    initialData: initialSession,
  });

  const healthQuery = useQuery({
    queryKey: ['system', 'health'],
    queryFn: bffGetHealth,
    initialData: initialHealth ?? undefined,
    refetchInterval: 30_000,
  });

  const session = meQuery.data ?? initialSession;
  const health = healthQuery.data;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Workspace Overview
          </h1>
          <p className="text-sm text-slate-600">
            Verified tenant identity and live API dependency telemetry.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void healthQuery.refetch()}
          disabled={healthQuery.isFetching}
          className="gap-2 self-start sm:self-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${healthQuery.isFetching ? 'animate-spin' : ''}`}
          />
          Refresh Health
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Verified Identity & Organization Card */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-indigo-600" />
                <CardTitle>Authenticated Identity</CardTitle>
              </div>
              <Badge variant="success">Verified Session</Badge>
            </div>
            <CardDescription>
              Resolved live from PostgreSQL via server-side HttpOnly JWT proxy.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                User Account
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-base font-bold text-slate-900">
                    {session.user.fullName}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-600">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    <span>{session.user.email}</span>
                  </div>
                </div>
                <Badge
                  variant={
                    session.user.isEmailVerified ? 'success' : 'secondary'
                  }
                >
                  {session.user.isEmailVerified
                    ? 'Email Verified'
                    : 'Verification Pending'}
                </Badge>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Active Organization Context
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-indigo-600" />
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {session.organization.name}
                    </div>
                    <div className="font-mono text-xs text-slate-500">
                      slug: {session.organization.slug}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>{session.organization.role}</Badge>
                  <Badge variant="outline">{session.organization.plan}</Badge>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Live Backend Health Card */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-5 w-5 text-indigo-600" />
                <CardTitle>Backend Health Status</CardTitle>
              </div>
              {health ? (
                <Badge
                  variant={
                    health.status === 'healthy'
                      ? 'success'
                      : health.status === 'degraded'
                        ? 'warning'
                        : 'destructive'
                  }
                >
                  {health.status.toUpperCase()}
                </Badge>
              ) : (
                <Badge variant="destructive">UNAVAILABLE</Badge>
              )}
            </div>
            <CardDescription>
              Live probes from NestJS `/api/v1/health` (PostgreSQL & Redis).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {healthQuery.isError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertCircle className="h-4 w-4" />
                  Backend health probe unreachable
                </div>
                <p className="mt-1 text-red-700">
                  {healthQuery.error instanceof Error
                    ? healthQuery.error.message
                    : 'Unable to reach backend health endpoint.'}
                </p>
              </div>
            ) : !health ? (
              <div className="space-y-3">
                <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <Database className="h-4 w-4 text-slate-600" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        PostgreSQL (RLS Enforced)
                      </div>
                      <div className="text-xs text-slate-500">
                        {health.checks.postgres.latencyMs !== undefined
                          ? `Latency: ${health.checks.postgres.latencyMs}ms`
                          : health.checks.postgres.error ?? 'Probe completed'}
                      </div>
                    </div>
                  </div>
                  <Badge
                    variant={
                      health.checks.postgres.status === 'up'
                        ? 'success'
                        : 'destructive'
                    }
                  >
                    {health.checks.postgres.status.toUpperCase()}
                  </Badge>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <Server className="h-4 w-4 text-slate-600" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        Redis Cache
                      </div>
                      <div className="text-xs text-slate-500">
                        {health.checks.redis.latencyMs !== undefined
                          ? `Latency: ${health.checks.redis.latencyMs}ms`
                          : health.checks.redis.error ?? 'Optional dependency'}
                      </div>
                    </div>
                  </div>
                  <Badge
                    variant={
                      health.checks.redis.status === 'up'
                        ? 'success'
                        : 'warning'
                    }
                  >
                    {health.checks.redis.status.toUpperCase()}
                  </Badge>
                </div>

                <div className="flex items-center justify-between px-1 pt-1 text-xs text-slate-500">
                  <span>
                    Service: {health.service} v{health.version}
                  </span>
                  <span>Uptime: {Math.round(health.uptimeSeconds)}s</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Transparent Domain Integration Status */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-600" />
            <CardTitle>Tenant Domain Modules Pending Backend Cutover</CardTitle>
          </div>
          <CardDescription>
            Authentication and PostgreSQL Row-Level Security are active. Domain UI modules stay intentionally decoupled until their PostgreSQL endpoints replace backend mocks.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Phase 1: Auth & Shell
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Active via HttpOnly BFF cookies and PostgreSQL `/auth/me` verification.
              </p>
            </div>
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-3.5">
              <div className="text-xs font-bold text-slate-700">
                Phase 3: Services & Topology
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Awaiting tenant-scoped PostgreSQL persistence in `ServicesModule`.
              </p>
            </div>
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-3.5">
              <div className="text-xs font-bold text-slate-700">
                Phases 4–5: Incidents & Telemetry
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Awaiting guarded PostgreSQL incident timeline, RCA, and ingestion routes.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
