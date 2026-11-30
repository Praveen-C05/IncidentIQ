'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  ShieldCheck,
  Cpu,
  GitPullRequest,
  Activity,
  DollarSign,
  Layers,
  ArrowRight,
  CheckCircle2,
  Clock,
  Terminal,
  ExternalLink,
  ChevronRight,
  GitCommit,
  FileText,
  Server,
  Zap,
} from 'lucide-react';

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<'rca' | 'timeline' | 'remediation' | 'topology' | 'slo'>('rca');
  const [actionApproved, setActionApproved] = useState(false);

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-200">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight text-slate-900">IncidentIQ</span>
              <span className="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 border border-indigo-200">
                v1.0 Baseline
              </span>
            </div>
          </div>
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
            <a href="#features" className="hover:text-indigo-600 transition">Capabilities</a>
            <a href="#preview" className="hover:text-indigo-600 transition">Interactive Console</a>
            <a href="#architecture" className="hover:text-indigo-600 transition">Architecture</a>
            <a href="#local-dev" className="hover:text-indigo-600 transition">Local ₹0 Stack</a>
          </nav>
          <div className="flex items-center gap-3">
            <a
              href="http://localhost:3001/docs"
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition shadow-sm"
            >
              <Terminal className="h-3.5 w-3.5" />
              API Docs
              <ExternalLink className="h-3 w-3 text-slate-400" />
            </a>
            <a
              href="#preview"
              className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-300 hover:bg-indigo-500 transition"
            >
              Explore Console
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-16 pb-20 lg:pt-24 lg:pb-28 bg-gradient-to-b from-white via-slate-50 to-indigo-50/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3.5 py-1 text-xs font-medium text-indigo-700 border border-indigo-200 mb-8">
            <ShieldCheck className="h-4 w-4" />
            Evidence-Grounded AI · Human-Approved Remediation · Tenant Isolation
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-950 sm:text-6xl max-w-4xl mx-auto leading-tight">
            Stop firefighting alert storms.{' '}
            <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">
              Start diagnosing with evidence.
            </span>
          </h1>
          <p className="mt-6 text-lg leading-8 text-slate-600 max-w-2xl mx-auto">
            IncidentIQ correlates multi-signal telemetry across your services, uncovers the true root cause with verified evidence citations, and generates human-guarded Auto-Fix PRs.
          </p>

          <div className="mt-10 flex items-center justify-center gap-x-4">
            <a
              href="#preview"
              className="rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-indigo-200 hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 transition flex items-center gap-2"
            >
              Launch Live Incident Console
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href="#local-dev"
              className="rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-slate-700 border border-slate-200 shadow-sm hover:bg-slate-50 transition"
            >
              Start at ₹0 (Local Docker)
            </a>
          </div>

          {/* Quick Metrics Bar */}
          <div className="mt-14 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl mx-auto">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-left">
              <div className="text-2xl font-bold text-slate-900">73%</div>
              <div className="text-xs text-slate-500 mt-0.5">Faster MTTR in Pilot Scenarios</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-left">
              <div className="text-2xl font-bold text-indigo-600">100%</div>
              <div className="text-xs text-slate-500 mt-0.5">Evidence Grounded Findings</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-left">
              <div className="text-2xl font-bold text-slate-900">Gate-Guarded</div>
              <div className="text-xs text-slate-500 mt-0.5">High-Risk Auto Remediation</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-left">
              <div className="text-2xl font-bold text-violet-600">Postgres RLS</div>
              <div className="text-xs text-slate-500 mt-0.5">Kernel Multi-Tenant Defense</div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Incident Console Preview */}
      <section id="preview" className="py-16 bg-white border-y border-slate-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">Live Incident Command Center</span>
              <h2 className="text-3xl font-bold tracking-tight text-slate-900 mt-1">
                Active Incident: INC-1042
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 border border-red-200 px-3 py-1 text-xs font-bold text-red-700 animate-pulse">
                <span className="h-2 w-2 rounded-full bg-red-600"></span>
                P0 CRITICAL OUTAGE
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                Status: INVESTIGATING
              </span>
            </div>
          </div>

          {/* Interactive Console Card */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 shadow-lg overflow-hidden">
            {/* Header info bar */}
            <div className="bg-slate-900 px-6 py-4 text-white flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold text-base">Elevated 504 Gateway Timeouts in Payment Processing Flow</h3>
                <p className="text-xs text-slate-400 mt-0.5">Primary Affected Service: <strong className="text-white">payment-service</strong> (Production) · Correlated alerts: 4</p>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <div>
                  <span className="text-slate-400">Error Budget Burn:</span>{' '}
                  <span className="font-bold text-amber-400">14.2x</span>
                </div>
                <div>
                  <span className="text-slate-400">Responder:</span>{' '}
                  <span className="font-bold text-white">Praveen P (Lead)</span>
                </div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-slate-200 bg-white px-6 overflow-x-auto">
              <button
                onClick={() => setActiveTab('rca')}
                className={`flex items-center gap-2 py-3.5 px-4 text-xs font-bold border-b-2 transition ${
                  activeTab === 'rca'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Cpu className="h-4 w-4" />
                AI Root Cause Analysis
                <span className="rounded-full bg-indigo-100 text-indigo-700 text-[10px] px-1.5 py-0.2">94% Conf.</span>
              </button>
              <button
                onClick={() => setActiveTab('timeline')}
                className={`flex items-center gap-2 py-3.5 px-4 text-xs font-bold border-b-2 transition ${
                  activeTab === 'timeline'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Clock className="h-4 w-4" />
                Incident Timeline & Evidence
              </button>
              <button
                onClick={() => setActiveTab('remediation')}
                className={`flex items-center gap-2 py-3.5 px-4 text-xs font-bold border-b-2 transition ${
                  activeTab === 'remediation'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <GitPullRequest className="h-4 w-4" />
                Guarded Remediation & Auto-PR
              </button>
              <button
                onClick={() => setActiveTab('topology')}
                className={`flex items-center gap-2 py-3.5 px-4 text-xs font-bold border-b-2 transition ${
                  activeTab === 'topology'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Layers className="h-4 w-4" />
                Blast Radius Topology
              </button>
              <button
                onClick={() => setActiveTab('slo')}
                className={`flex items-center gap-2 py-3.5 px-4 text-xs font-bold border-b-2 transition ${
                  activeTab === 'slo'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Activity className="h-4 w-4" />
                SLO & FinOps Impact
              </button>
            </div>

            {/* Tab Contents */}
            <div className="p-6">
              {activeTab === 'rca' && (
                <div className="space-y-6">
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-bold text-white uppercase">
                          Confirmed Fact
                        </span>
                        <h4 className="font-bold text-slate-900 text-sm">
                          HTTP Connection Pool Exhaustion in Stripe Client SDK v12
                        </h4>
                      </div>
                      <span className="text-xs font-semibold text-indigo-700 bg-white px-2 py-1 rounded border border-indigo-200">
                        Calibrated Confidence: 94%
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-700 leading-relaxed">
                      At 12:12 UTC, deployment <code className="bg-white px-1 py-0.5 rounded border border-indigo-100 text-indigo-800 font-mono">v2.4.2</code> upgraded the payment SDK without configuring <code className="bg-white px-1 py-0.5 rounded border border-indigo-100 text-indigo-800 font-mono">keepAlive: true</code> and socket reuse limits. Under normal load, client worker threads exhausted available TCP sockets, cascading into 504 timeouts across upstream order-service and api-gateway.
                    </p>
                  </div>

                  <div>
                    <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                      Grounding Evidence Citations (Audit-Ready)
                    </h5>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                          <GitCommit className="h-4 w-4 text-indigo-600" />
                          Commit <code className="text-xs font-mono">a48b928</code>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          feat(payment): upgrade stripe client SDK v12 merged 8 mins prior to alert storm.
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                          <FileText className="h-4 w-4 text-red-600" />
                          Error Logs
                        </div>
                        <p className="text-xs text-slate-600 mt-1 font-mono">
                          EHOSTUNREACH: Socket hang up on payment-service pool worker-4.
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                          <Activity className="h-4 w-4 text-amber-600" />
                          TCP Metric Spike
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          Active socket connections spiked from 45 to 2,048 (100% capacity limit).
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'timeline' && (
                <div className="space-y-4">
                  <div className="border-l-2 border-indigo-200 pl-4 space-y-6">
                    <div className="relative">
                      <div className="absolute -left-[21px] top-1 h-3 w-3 rounded-full bg-red-500 border-2 border-white"></div>
                      <span className="text-[10px] font-mono text-slate-400">12:12 UTC</span>
                      <p className="text-xs font-bold text-slate-900">Deployment v2.4.2 Deployed to Production</p>
                      <p className="text-xs text-slate-600">Container image updated by GitHub Actions workflow #4182.</p>
                    </div>
                    <div className="relative">
                      <div className="absolute -left-[21px] top-1 h-3 w-3 rounded-full bg-amber-500 border-2 border-white"></div>
                      <span className="text-[10px] font-mono text-slate-400">12:20 UTC</span>
                      <p className="text-xs font-bold text-slate-900">Alert Rule "HTTP 5xx Rate &gt; 5%" Triggered</p>
                      <p className="text-xs text-slate-600">payment-service p99 latency exceeded 3200ms threshold.</p>
                    </div>
                    <div className="relative">
                      <div className="absolute -left-[21px] top-1 h-3 w-3 rounded-full bg-indigo-500 border-2 border-white"></div>
                      <span className="text-[10px] font-mono text-slate-400">12:21 UTC</span>
                      <p className="text-xs font-bold text-slate-900">IncidentIQ Correlation Engine Grouped 4 Alerts</p>
                      <p className="text-xs text-slate-600">Identified blast radius spanning order-service and api-gateway.</p>
                    </div>
                    <div className="relative">
                      <div className="absolute -left-[21px] top-1 h-3 w-3 rounded-full bg-violet-600 border-2 border-white"></div>
                      <span className="text-[10px] font-mono text-slate-400">12:22 UTC</span>
                      <p className="text-xs font-bold text-slate-900">AI RCA Engine Generated Confirmed Hypothesis</p>
                      <p className="text-xs text-slate-600">Linked commit a48b928 to TCP socket exhaustion with 94% confidence.</p>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'remediation' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-amber-600 px-2 py-0.5 text-[11px] font-bold text-white uppercase">
                          Action 1 · HIGH RISK
                        </span>
                        <h4 className="font-bold text-slate-900 text-sm">
                          Immediate Rollback: Revert deployment to v2.4.1
                        </h4>
                      </div>
                      <span className="text-xs font-semibold text-amber-800 bg-white px-2 py-0.5 rounded border border-amber-200">
                        Human Approval Required
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-700">
                      Rollback target: <code className="bg-white px-1 py-0.5 rounded font-mono">payment-service:v2.4.1</code>. This immediately restores the stable client pool configuration.
                    </p>

                    <div className="mt-4 pt-3 border-t border-amber-200/60 flex items-center justify-between">
                      <div className="text-xs text-slate-600">
                        {actionApproved ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-bold">
                            <CheckCircle2 className="h-4 w-4" />
                            Approved by Praveen P (Lead Responder) · Execution in Progress
                          </span>
                        ) : (
                          <span>Requires explicit responder sign-off to execute in Production</span>
                        )}
                      </div>
                      {!actionApproved && (
                        <div className="flex gap-2">
                          <button
                            onClick={() => setActionApproved(true)}
                            className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-500 transition"
                          >
                            Approve Rollback
                          </button>
                          <button className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition">
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-bold text-white uppercase">
                          Action 2 · AUTO-PR
                        </span>
                        <h4 className="font-bold text-slate-900 text-sm">
                          GitHub Pull Request #214: Fix connection pool keep-alive
                        </h4>
                      </div>
                      <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                        Created via Isolated Sandbox
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600">
                      Auto-PR agent inspected repository checkout, patched socket reuse config in <code className="font-mono text-xs">src/config/stripe.ts</code>, and generated regression unit tests.
                    </p>
                    <div className="mt-3 flex items-center gap-3 text-xs text-slate-500">
                      <span>Branch: <code className="text-xs font-mono">incidentiq/fix-inc-1042</code></span>
                      <span>·</span>
                      <span className="text-emerald-600 font-medium">Tests Passing (14/14)</span>
                      <span>·</span>
                      <span className="text-slate-400">Awaiting human review prior to merge</span>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'topology' && (
                <div className="rounded-xl border border-slate-200 bg-slate-900 p-6 text-white">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">
                    Directed Blast Radius Graph (@xyflow/react)
                  </h4>
                  <div className="flex flex-col md:flex-row items-center justify-center gap-6 py-6">
                    <div className="rounded-lg border border-slate-700 bg-slate-800 p-3 text-center min-w-[140px]">
                      <Server className="h-5 w-5 mx-auto text-emerald-400 mb-1" />
                      <div className="text-xs font-bold">API Gateway</div>
                      <div className="text-[10px] text-emerald-400">HEALTHY</div>
                    </div>
                    <div className="text-slate-500 font-mono">────►</div>
                    <div className="rounded-lg border border-amber-600/80 bg-slate-800 p-3 text-center min-w-[140px] shadow-sm shadow-amber-900/30">
                      <Server className="h-5 w-5 mx-auto text-amber-400 mb-1" />
                      <div className="text-xs font-bold">Order Service</div>
                      <div className="text-[10px] text-amber-400">DEGRADED (Downstream)</div>
                    </div>
                    <div className="text-red-500 font-mono">────►</div>
                    <div className="rounded-lg border-2 border-red-500 bg-red-950/40 p-3 text-center min-w-[140px] shadow-lg shadow-red-900/40 animate-pulse">
                      <Server className="h-5 w-5 mx-auto text-red-400 mb-1" />
                      <div className="text-xs font-bold text-red-200">Payment Service</div>
                      <div className="text-[10px] font-bold text-red-400">CRITICAL ROOT CAUSE</div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'slo' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Service Level Objective (SLO)</h4>
                    <div className="mt-3 flex items-baseline justify-between">
                      <span className="text-3xl font-extrabold text-slate-900">99.82%</span>
                      <span className="text-xs font-semibold text-slate-500">Target: 99.90% (30d)</span>
                    </div>
                    <div className="mt-3 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-amber-500 w-[78%]"></div>
                    </div>
                    <p className="mt-2 text-xs text-amber-700">Error Budget Burn Rate currently 14.2x above baseline.</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">FinOps Cost Comparison</h4>
                    <div className="mt-3 flex items-baseline justify-between">
                      <span className="text-3xl font-extrabold text-indigo-600">+$12.40/mo</span>
                      <span className="text-xs font-semibold text-slate-500">AWS us-east-1 pricing</span>
                    </div>
                    <p className="mt-3 text-xs text-slate-600">
                      Estimated infrastructure cost difference between Rollback vs. Scaling Pod Replicas 3x.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Architecture Section */}
      <section id="architecture" className="py-16 bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">Modular Monolith Architecture</span>
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 mt-1">
              Engineered for Simplicity First, Extracted for Scale Later
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              Avoid premature microservice overhead. Start with a unified NestJS API, PostgreSQL with pgvector, and decoupled asynchronous workers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="h-8 w-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-sm mb-4">
                01
              </div>
              <h3 className="font-bold text-slate-900 text-base">Next.js Web Experience</h3>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Next.js App Router with Tailwind CSS, Apache ECharts, and @xyflow/react for real-time service dependency graphs and incident triage dashboards.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="h-8 w-8 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center font-bold text-sm mb-4">
                02
              </div>
              <h3 className="font-bold text-slate-900 text-base">NestJS + Fastify Core API</h3>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                High-throughput Fastify HTTP engine with Drizzle ORM, Row-Level Security (RLS) tenant isolation, and strict domain boundaries.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="h-8 w-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center font-bold text-sm mb-4">
                03
              </div>
              <h3 className="font-bold text-slate-900 text-base">Python FastAPI AI Engine</h3>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Dedicated asynchronous AI service with LangGraph agent coordination, pgvector semantic incident retrieval, and multi-modal evidence synthesis.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Local Development at ₹0 */}
      <section id="local-dev" className="py-16 bg-white border-t border-slate-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl bg-slate-900 text-white p-8 sm:p-12 shadow-xl">
            <div className="max-w-2xl">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-400">Local-First Development Model (ADR-008)</span>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1 text-white">
                Start Building at ₹0 with Local Containers
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-3 leading-relaxed">
                No cloud subscriptions required. Everything runs locally using Docker Compose, PostgreSQL 16 (with pgvector), Redis, and mock telemetry adapters.
              </p>

              <div className="mt-6 rounded-lg bg-slate-950 p-4 font-mono text-xs text-slate-200 border border-slate-800">
                <div className="text-slate-500"># 1. Start local PostgreSQL (with pgvector) &amp; Redis</div>
                <div className="text-indigo-400">docker compose -f infrastructure/docker-compose.yml up -d</div>
                <div className="text-slate-500 mt-2"># 2. Start all services via Turborepo</div>
                <div className="text-indigo-400">pnpm run dev</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-8 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          IncidentIQ · AI-Native SRE &amp; DevOps Intelligence Platform · Version 1.0 Baseline
        </div>
      </footer>
    </div>
  );
}
