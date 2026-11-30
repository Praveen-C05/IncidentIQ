# ADR-001: Modular Monolith for Core API; Separate AI and Worker Processes

## Status
Accepted

## Context
IncidentIQ requires a diverse set of capabilities: multi-tenant authentication, project and service catalog management, alert evaluation, incident orchestration, telemetry processing, and AI-driven root cause analysis (RCA). While these capabilities span different domains, splitting the application prematurely into dozens of microservices would introduce substantial operational overhead, network latency, distributed transaction complexity, and deployment friction for a small engineering team.

## Decision
We adopt a **modular monolith** architecture for the primary business API (`apps/api`), complemented by decoupled asynchronous processes for telemetry processing (`services/event-processor`) and AI workflows (`services/ai-engine`).

- The core API encapsulates domain boundaries (Identity, Catalog, Incidents, Alerts, Remediation, SLOs) with strict internal interfaces and domain events.
- Heavy asynchronous tasks (telemetry batch processing, alert correlation, background workers) run in separate worker processes.
- AI orchestration and model execution run in a dedicated Python service (`ai-engine`) leveraging specialized libraries (FastAPI, LangGraph).

## Consequences
- **Positive**: Simplified deployment, local development ergonomics, lower infrastructure cost, shared type definitions, easy refactoring.
- **Negative**: Requires strict discipline to prevent tight cross-module coupling in the database layer; teams must avoid cross-module table joins where domain boundaries apply.
