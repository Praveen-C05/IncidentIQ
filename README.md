# IncidentIQ

> **AI-native DevOps and Site Reliability Engineering Intelligence Platform**  
> *Transforming reactive alert noise into evidence-based diagnosis, controlled remediation, and continuous reliability.*

[![Status](https://img.shields.io/badge/Status-Proposed%20Baseline%20v1.0-blue.svg)]()
[![License](https://img.shields.io/badge/License-Proprietary-red.svg)]()

---

## 🎯 Executive Summary

**IncidentIQ** is an enterprise-grade, multi-tenant SRE intelligence platform. It bridges fragmented monitoring tools, alerting engines, deployment pipelines, and cloud cost systems into a unified, evidence-driven operational command center.

During an outage, IncidentIQ automatically:
1. **Correlates incoming alerts** across services to identify the true blast radius.
2. **Collects multi-modal evidence** (telemetry, logs, metrics, trace spans, recent Git commits, and deployment events).
3. **Conducts AI Root Cause Analysis (RCA)** with transparent evidence citations and confidence scoring.
4. **Proposes guarded remediations** and Auto-Fix GitHub Pull Requests with strict human approval gates.
5. **Calculates SLO error budget burns & FinOps cloud cost impact** to ensure reliability and fiscal discipline.

---

## 🏛️ Architecture Overview

IncidentIQ follows a **modular monolith** design for core business logic, accompanied by decoupled asynchronous workers and an AI orchestration engine:

```
                          ┌──────────────────────────┐
                          │   Modern Web App (Next)  │
                          │   Tailwind + shadcn/ui   │
                          │  Apache ECharts + xyflow │
                          └─────────────┬────────────┘
                                        │ (REST / JSON / OTLP)
                                        ▼
                          ┌──────────────────────────┐
                          │    Core API (NestJS)     │
                          │     Fastify Adapter      │
                          ├──────────────────────────┤
                          │ • Identity & Multi-Tenancy
                          │ • Service Catalog & Graph│
                          │ • Alert Evaluation       │
                          │ • Incident Orchestration │
                          │ • Remediation & Approval │
                          │ • SLOs & FinOps          │
                          └─────┬──────────────┬─────┘
                                │              │
            ┌───────────────────┴──┐        ┌──┴───────────────────┐
            ▼                      ▼        ▼                      ▼
┌────────────────────────┐  ┌────────────┐  ┌────────────────────────┐
│ PostgreSQL 16+ pgvector│  │   Redis    │  │  AI Engine (FastAPI)   │
│  Drizzle ORM + RLS     │  │ Cache/Queue│  │  LangGraph + Adapters  │
└────────────────────────┘  └────────────┘  └────────────────────────┘
```

---

## 📁 Repository Structure

```
IncidentIQ/
├── apps/
│   ├── web/                 # Next.js frontend (App router, shadcn/ui, ECharts, xyflow)
│   └── api/                 # NestJS + Fastify core API (Modular monolith)
├── services/
│   ├── ai-engine/           # Python FastAPI + LangGraph AI service
│   └── event-processor/     # Telemetry & alert correlation workers
├── packages/
│   ├── shared/              # Shared TypeScript types, constants & utilities
│   ├── validation/          # Shared validation schemas (Zod)
│   └── config/              # Shared ESLint, Prettier, and TypeScript configs
├── infrastructure/          # Docker Compose, PostgreSQL init, migrations & Terraform
└── docs/                    # SRS/SAD v1.0, Architecture Decision Records (ADRs)
    ├── SRS_SAD_v1.0.md
    └── adr/                 # ADR-001 through ADR-010
```

---

## 🚦 Roadmap & Implementation Phases

| Phase | Milestone | Scope | Status |
| :---: | :--- | :--- | :---: |
| **0** | **Foundation** | Monorepo setup, Docker environment, design system, CI, documentation | 🔄 Baseline Set |
| **1** | **Landing & App Shell** | Marketing landing page, navigation shell, dashboard preview, demo data | ⏳ Planned |
| **2** | **Core Identity & Catalog** | Multi-tenant auth, organizations, projects, service catalog & topology graph | ⏳ Planned |
| **3** | **Monitoring & Incidents** | Telemetry ingestion API, alert rule engine, incident lifecycle & timeline | ⏳ Planned |
| **4** | **AI RCA Engine** | Evidence collection, multi-modal RCA pipeline, hypothesis ranking | ⏳ Planned |
| **5** | **Remediation & Auto-PR** | Recommendation engine, approval workflows, isolated GitHub Auto-PR | ⏳ Planned |
| **6** | **Reliability & FinOps** | SLO attainment, error budgets, cloud cost attribution & estimates | ⏳ Planned |
| **7** | **Advanced SRE** | eBPF agent telemetry, chaos experiments, real-time live topology | ⏳ Planned |
| **8** | **SaaS Hardening** | Billing, metered usage, SSO/SCIM, security audits & production readiness | ⏳ Planned |

---

## 📚 Architectural Decision Records (ADRs)

All core architecture decisions are documented under [`docs/adr/`](docs/adr/):

- [ADR-001: Modular Monolith for Core API; Separate AI and Worker Processes](docs/adr/ADR-001-modular-monolith.md)
- [ADR-002: PostgreSQL as Primary Transactional Database](docs/adr/ADR-002-postgresql-primary-database.md)
- [ADR-003: NestJS with Fastify Adapter for Backend](docs/adr/ADR-003-nestjs-fastify-backend.md)
- [ADR-004: Drizzle ORM and Versioned Migrations](docs/adr/ADR-004-drizzle-orm-migrations.md)
- [ADR-005: OpenTelemetry as Telemetry Interoperability Layer](docs/adr/ADR-005-opentelemetry-standard.md)
- [ADR-006: Separate High-Volume Telemetry Storage from Product Database](docs/adr/ADR-006-telemetry-storage-separation.md)
- [ADR-007: Human Approval for Production-Impacting AI Remediation](docs/adr/ADR-007-human-approval-remediation.md)
- [ADR-008: Local-First Development and Cost-Controlled Cloud Rollout](docs/adr/ADR-008-local-first-development.md)
- [ADR-009: Tenant Isolation Using Application Authorization plus PostgreSQL RLS](docs/adr/ADR-009-tenant-isolation-rls.md)
- [ADR-010: Advanced Infrastructure Technologies Introduced Only When Justified](docs/adr/ADR-010-justified-infrastructure-scaling.md)

---

## 🛠️ Prerequisites & Local Development

- **Node.js**: `v20+` or `v24+` (LTS recommended)
- **Package Manager**: `pnpm` (v9+)
- **Python**: `3.11+`
- **Docker & Docker Compose**: For local PostgreSQL (with pgvector) and Redis
