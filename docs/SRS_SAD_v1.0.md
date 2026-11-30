# INCIDENTIQ

## Software Requirements Specification & Software Architecture Document
### AI-native DevOps and Site Reliability Engineering Intelligence Platform

**Version 1.0**  |  **Status: Proposed baseline**  |  **Date: 30 November 2026**

*Prepared as the project-wide requirements and design reference*

---

### Document Control

| Field | Value |
| :--- | :--- |
| **Document title** | IncidentIQ Software Requirements Specification (SRS) and Software Architecture Document (SAD) |
| **Version** | 1.0 |
| **Status** | Proposed baseline for review |
| **Product** | IncidentIQ |
| **System type** | Multi-tenant enterprise SaaS web platform with API, telemetry ingestion and AI services |
| **Primary audience** | Product owner, developers, QA, DevOps/SRE, security reviewers and future contributors |
| **Source of scope** | IncidentIQ project vision and decisions established in project planning |

### Revision History

| Version | Date | Description |
| :--- | :--- | :--- |
| 1.0 | 30 Nov 2026 | Initial comprehensive product SRS and architecture baseline |

---

### How to Use This Document

This document defines the intended complete product. Requirements are tagged by priority and delivery phase. It is not a claim that every capability is already implemented.

- **MUST**: required for the stated release or capability.
- **SHOULD**: strongly recommended; may be deferred with a documented decision.
- **COULD**: optional enhancement.
- **P0**: foundation/MVP; **P1**: core product; **P2**: advanced platform; **P3**: enterprise/scale expansion.

*Where quantitative targets are stated, they are initial engineering targets to validate through load tests and operational evidence, not guarantees before implementation.*

---

## Contents

1. [Introduction](#1-introduction)
2. [Product Vision and Scope](#2-product-vision-and-scope)
3. [Stakeholders and User Classes](#3-stakeholders-and-user-classes)
4. [Operating Environment and Assumptions](#4-operating-environment-and-assumptions)
5. [Functional Requirements](#5-functional-requirements)
6. [External Interface Requirements](#6-external-interface-requirements)
7. [Non-Functional Requirements](#7-non-functional-requirements)
8. [Use Cases and Workflows](#8-use-cases-and-workflows)
9. [Data and Information Requirements](#9-data-and-information-requirements)
10. [System Architecture](#10-system-architecture)
11. [Technology Stack](#11-technology-stack)
12. [Security and Privacy Architecture](#12-security-and-privacy-architecture)
13. [AI/ML Design and Safety](#13-aiml-design-and-safety)
14. [Deployment and DevOps](#14-deployment-and-devops)
15. [Testing and Quality Strategy](#15-testing-and-quality-strategy)
16. [Acceptance Criteria](#16-acceptance-criteria)
17. [Risks and Mitigations](#17-risks-and-mitigations)
18. [Delivery Roadmap](#18-delivery-roadmap)
19. [Traceability Overview](#19-traceability-overview)
20. [Glossary and Open Decisions](#20-glossary-and-open-decisions)
- [Appendix A – Recommended Initial MVP Modules](#appendix-a--recommended-initial-mvp-modules)
- [Appendix B – Architecture Decision Records to Create](#appendix-b--architecture-decision-records-to-create)
- [Appendix C – Product Boundary Statement](#appendix-c--product-boundary-statement)

---

## 1. Introduction

### 1.1 Purpose
This specification defines the functional and non-functional requirements, interfaces, constraints, architecture and acceptance approach for IncidentIQ. It provides a shared baseline for implementation, testing, review and future extension.

### 1.2 Intended Audience
- Product owner and project stakeholders
- Frontend, backend, AI and platform developers
- QA and test engineers
- DevOps, cloud and SRE engineers
- Security and architecture reviewers

### 1.3 Product Definition
IncidentIQ is a multi-tenant platform that collects operational signals, detects abnormal behavior, correlates alerts, manages incidents, investigates probable root causes using evidence, recommends safe remediation, and helps teams improve reliability and reduce cloud waste.

### 1.4 Problem Statement
Engineering teams commonly work across disconnected monitoring, alerting, deployment, ticketing, cloud cost and incident tools. During an outage, responders must manually correlate events, identify the affected dependency chain, find relevant deployments, search historical incidents and decide on a recovery action. IncidentIQ aims to reduce this fragmented investigation effort through a unified, evidence-driven workflow.

### 1.5 Definitions and References
- **SRS**: Software Requirements Specification; defines what the system must do.
- **SAD**: Software Architecture Document; defines the proposed structure and technical decisions.
- **SRE**: Site Reliability Engineering.
- **RCA**: Root Cause Analysis.
- **SLO**: Service Level Objective.
- **RLS**: PostgreSQL Row-Level Security.
- **RAG**: Retrieval-Augmented Generation.
- **eBPF**: Linux kernel technology used for programmable observability and networking.

*This document follows common SRS and architecture-document practices. It is a project-specific specification, not a claim of formal certification or full compliance with any standard.*

---

## 2. Product Vision and Scope

### 2.1 Vision
Build a proactive, AI-native SRE platform that moves teams from reactive alert handling toward evidence-based diagnosis, controlled remediation and continuous prevention.

### 2.2 Product Goals
- Provide a unified view of monitored projects, environments, services and incidents.
- Correlate related alerts and identify affected services and probable blast radius.
- Collect and organize logs, metrics, traces, deployment events and relevant configuration changes.
- Generate explainable RCA findings with evidence references and calibrated confidence.
- Recommend remediation and require human approval for high-risk actions.
- Learn from resolved incidents, postmortems and runbooks.
- Support reliability objectives, error budgets, cloud cost analysis and controlled chaos experiments.
- Offer a secure multi-tenant SaaS foundation that can evolve from a local prototype to cloud deployment.

### 2.3 In Scope
- Web application and responsive landing page.
- Organization, user, team, project and environment management.
- Service registration, dependency graph and ownership.
- Telemetry ingestion API and integration framework.
- Alert rules, alert lifecycle and incident correlation.
- Incident workflow, timeline, evidence and postmortem.
- AI RCA, historical incident search and recommendations.
- Approval-based remediation and GitHub Auto-PR workflow.
- SLO dashboards and reliability reporting.
- FinOps cost attribution and remediation cost estimates.
- Chaos experiment planning and guarded execution.
- Audit logs, usage metering, webhooks and subscription metadata.
- Cloud deployment, CI/CD and platform observability.

### 2.4 Out of Scope for Initial MVP
- Unrestricted autonomous production remediation or automatic AI code merge.
- Guaranteed detection of every failure or guaranteed correct root cause.
- Capturing arbitrary decrypted payloads through eBPF without required visibility or instrumentation.
- Full enterprise SSO/SCIM and complex compliance certification in the first release.
- Native iOS/Android applications.
- Replacing all specialized monitoring products in the first milestone.
- Production-scale Kafka/ClickHouse/Kubernetes deployment before workload justifies it.

### 2.5 Success Measures

| Measure | Initial target / evaluation |
| :--- | :--- |
| **Incident investigation time** | Establish baseline; demonstrate measurable reduction in pilot scenarios |
| **RCA evidence coverage** | Each generated finding references available evidence or is clearly marked as hypothesis |
| **Alert correlation** | Reduce duplicate incidents in defined test scenarios |
| **Tenant isolation** | Zero cross-tenant access in authorization and RLS tests |
| **Operational readiness** | Health checks, logs, metrics, backups and deployment rollback documented |
| **Developer usability** | Core workflows usable without command-line interaction after setup |

---

## 3. Stakeholders and User Classes

| User Class | Primary Responsibilities | Typical Permissions |
| :--- | :--- | :--- |
| **Organization Owner** | Own organization, billing and access | Full organization control |
| **Organization Admin** | Manage members, projects, integrations | Administrative except owner-only actions |
| **SRE / Incident Responder** | Investigate and resolve incidents | Read/write incidents, services and runbooks |
| **Service Owner / Engineer** | Maintain assigned services and deployments | Service-scoped operations |
| **Viewer / Executive** | Review status, reliability and reports | Read-only |
| **Security / Auditor** | Review sensitive actions and audit trail | Read audit records, limited administrative access |
| **Billing Admin** | Manage plans and usage | Subscription and usage access |
| **Platform Operator** | Operate IncidentIQ infrastructure | Platform-level access separated from tenant access |

### 3.1 Authorization Principles
- Access is granted through organization membership and role-based permissions.
- Project and service access may be further restricted by scopes.
- Tenant administrators cannot access another tenant's data.
- Platform operators must use audited, least-privilege operational access.
- Approval authority for remediation is distinct from the ability to propose an action.

---

## 4. Operating Environment and Assumptions

### 4.1 Development Environment
- Windows development workstation using PowerShell and Docker Desktop with WSL2 where needed.
- Node.js compatible LTS, pnpm, Git and Visual Studio Code.
- Python environment for the AI service.
- Local PostgreSQL and Redis via containers; local mock telemetry and optional local model.

### 4.2 Target Runtime
- **Web client**: Modern evergreen browsers, responsive desktop and mobile layouts.
- **API and workers**: Linux containers.
- **eBPF agent**: Supported Linux kernel environments; not a native Windows kernel agent.
- **Cloud deployment**: AWS is the initial target; architecture should avoid unnecessary provider lock-in.

### 4.3 Assumptions
- The initial build is a single-developer project and must be modular and achievable incrementally.
- Free/open-source tools and local simulation are preferred for early development.
- External AI provider use is optional; an adapter permits local or hosted model selection.
- Production telemetry volume, tenant count and retention are unknown and must be measured before scaling infrastructure.

---

## 5. Functional Requirements

### 5.1 Authentication and Account Management

| ID | Priority | Requirement |
| :--- | :--- | :--- |
| **FR-IAM-001** | P0 | The system shall allow users to register using a valid email and password. |
| **FR-IAM-002** | P0 | The system shall verify email ownership before enabling protected account capabilities. |
| **FR-IAM-003** | P0 | The system shall allow users to sign in, sign out and securely manage sessions. |
| **FR-IAM-004** | P1 | The system shall support password reset using a time-limited, single-use token. |
| **FR-IAM-005** | P1 | The system shall support account status controls such as active, suspended and deactivated. |
| **FR-IAM-006** | P1 | The system shall provide secure session revocation and session expiration. |

### 5.2 Organizations, Teams and Access

| ID | Priority | Requirement |
| :--- | :--- | :--- |
| **FR-ORG-001** | P0 | A user shall be able to create an organization and become its initial owner. |
| **FR-ORG-002** | P0 | An organization owner/admin shall be able to invite users and assign roles. |
| **FR-ORG-003** | P0 | A user shall be able to belong to multiple organizations. |
| **FR-ORG-004** | P1 | An organization shall be able to create teams and manage team membership. |
| **FR-ORG-005** | P1 | The system shall enforce role and organization membership checks on every protected request. |
| **FR-ORG-006** | P1 | The system shall record security-sensitive membership and role changes in audit logs. |

### 5.3 Project and Environment Management

| ID | Priority | Requirement |
| :--- | :--- | :--- |
| **FR-PRJ-001** | P0 | An authorized organization member shall be able to create, view, update and archive projects. |
| **FR-PRJ-002** | P0 | A project shall support development, staging and production environments or configurable equivalents. |
| **FR-PRJ-003** | P0 | The system shall prevent duplicate project slugs within the same organization. |
| **FR-PRJ-004** | P1 | The system shall support project-level API keys and configurable scopes. |

### 5.4 Service Catalog and Topology

| ID | Priority | Requirement |
| :--- | :--- | :--- |
| **FR-SVC-001** | P0 | An authorized user shall be able to register and update monitored services. |
| **FR-SVC-002** | P0 | Each service shall be associated with a project and environment. |
| **FR-SVC-003** | P1 | Users shall be able to define service dependencies and ownership teams. |
| **FR-SVC-004** | P1 | The system shall visualize services and directed dependency relationships. |
| **FR-SVC-005** | P1 | The system shall identify potential downstream impact using the dependency graph. |
| **FR-SVC-006** | P2 | The topology view shall display live or recent service health and incident states. |

### 5.5 Telemetry Ingestion

| ID | Priority | Requirement |
| :--- | :--- | :--- |
| **FR-TEL-001** | P0 | The system shall provide authenticated ingestion endpoints for supported telemetry events. |
| **FR-TEL-002** | P0 | The ingestion API shall validate payload structure, timestamps and source identity. |
| **FR-TEL-003** | P1 | The platform shall support logs, metrics, traces and deployment/event metadata through adapters. |
| **FR-TEL-004** | P1 | The system shall reject or quarantine malformed, oversized or unauthorized telemetry. |
| **FR-TEL-005** | P1 | The system shall support retry-safe ingestion and duplicate detection where event identifiers exist. |
| **FR-TEL-006** | P2 | The platform shall accept OpenTelemetry-compatible data through a supported collector or adapter. |
| **FR-TEL-007** | P2 | The platform shall support eBPF-derived telemetry from supported Linux environments, subject to permissions and kernel capabilities. |

### 5.6 Alerting and Detection

| ID | Priority | Requirement |
| :--- | :--- | :--- |
| **FR-ALT-001** | P0 | Authorized users shall be able to create, edit, enable and disable alert rules. |
| **FR-ALT-002** | P0 | The system shall evaluate configured conditions over defined windows. |
| **FR-ALT-003** | P0 | The system shall create alert instances when conditions are met. |
| **FR-ALT-004** | P1 | Alerts shall support severity, acknowledgement, resolution and suppression states. |
| **FR-ALT-005** | P1 | The system shall group or correlate related alerts using configurable time, service and signal context. |
| **FR-ALT-006** | P2 | The system shall support baseline/anomaly detection as an additional detection method. |

### 5.7 Incident Management

| ID | Priority | Requirement |
| :--- | :--- | :--- |
| **FR-INC-001** | P0 | The system shall create an incident from an eligible alert or authorized manual action. |
| **FR-INC-002** | P0 | Each incident shall have a unique organization-scoped incident number. |
| **FR-INC-003** | P0 | Users shall be able to assign incidents to a user or team. |
| **FR-INC-004** | P0 | Incidents shall support a validated lifecycle from detection through resolution. |
| **FR-INC-005** | P0 | The system shall maintain a chronological incident event timeline. |
| **FR-INC-006** | P1 | An incident shall link related alerts, affected services, deployments and evidence. |
| **FR-INC-007** | P1 | Users shall be able to add notes, updates and relevant attachments. |
| **FR-INC-008** | P1 | The system shall support incident search, filtering, sorting and severity views. |
| **FR-INC-009** | P1 | Users shall be able to create and publish a postmortem after resolution. |

### 5.8 AI Root Cause Analysis

| ID | Priority | Requirement |
| :--- | :--- | :--- |
| **FR-AI-001** | P1 | An authorized user or workflow shall be able to start an RCA run for an incident. |
| **FR-AI-002** | P1 | The RCA workflow shall collect available logs, metrics, traces, deployments, dependency data and historical context. |
| **FR-AI-003** | P1 | The system shall persist RCA run status, model metadata, findings and completion time. |
| **FR-AI-004** | P1 | Each RCA finding shall identify supporting evidence or explicitly state that evidence is unavailable. |
| **FR-AI-005** | P1 | The system shall distinguish confirmed facts, correlations and hypotheses in its output. |
| **FR-AI-006** | P1 | The system shall display confidence as an estimate and not as a guarantee of correctness. |
| **FR-AI-007** | P2 | The platform shall search historical incidents and postmortems for similar cases. |
| **FR-AI-008** | P2 | The platform shall support specialized analysis agents coordinated by an orchestrator. |
| **FR-AI-009** | P2 | Users shall be able to rerun an investigation when new evidence is available. |

### 5.9 Remediation and Auto-PR

| ID | Priority | Requirement |
| :--- | :--- | :--- |
| **FR-REM-001** | P1 | The system shall present remediation recommendations linked to incidents and findings. |
| **FR-REM-002** | P1 | Each remediation shall include action type, parameters, risk, expected outcome and status. |
| **FR-REM-003** | P1 | The system shall require approval for configured high-risk actions. |
| **FR-REM-004** | P1 | The system shall record approver identity, decision, comments and timestamp. |
| **FR-REM-005** | P2 | The platform shall be able to create a GitHub pull request containing a proposed patch and regression test. |
| **FR-REM-006** | P2 | Auto-PR execution shall occur in an isolated environment with least-privilege credentials. |
| **FR-REM-007** | P2 | The platform shall not automatically merge or deploy an AI-generated patch by default. |
| **FR-REM-008** | P2 | The system shall verify recovery using configured health signals before marking an action successful. |

### 5.10 SLO and Reliability

| ID | Priority | Requirement |
| :--- | :--- | :--- |
| **FR-SLO-001** | P1 | Users shall be able to define service-level objectives for supported service indicators. |
| **FR-SLO-002** | P1 | The system shall calculate and display SLO attainment over configured windows. |
| **FR-SLO-003** | P1 | The system shall calculate an error budget based on the defined SLO and measurement data. |
| **FR-SLO-004** | P2 | The platform shall notify or create alerts when error budget thresholds are crossed. |

### 5.11 FinOps

| ID | Priority | Requirement |
| :--- | :--- | :--- |
| **FR-FIN-001** | P2 | The platform shall connect supported cloud cost data sources with explicit authorization. |
| **FR-FIN-002** | P2 | The system shall attribute available costs to accounts, projects or resources where metadata permits. |
| **FR-FIN-003** | P2 | The system shall compare estimated costs of alternative remediation strategies. |
| **FR-FIN-004** | P2 | Cost estimates shall display currency, pricing assumptions, region and estimate timestamp. |
| **FR-FIN-005** | P2 | The platform shall identify cost anomalies or high-cost resource patterns where sufficient data exists. |

### 5.12 Chaos Engineering

| ID | Priority | Requirement |
| :--- | :--- | :--- |
| **FR-CHA-001** | P2 | Users shall be able to define controlled chaos experiments in supported environments. |
| **FR-CHA-002** | P2 | Experiments shall specify target services, fault type, duration, limits and abort conditions. |
| **FR-CHA-003** | P2 | The platform shall support staging-first execution and approval gates for higher-risk experiments. |
| **FR-CHA-004** | P2 | The system shall record experiment execution, observations and recovery status. |
| **FR-CHA-005** | P2 | The system shall stop or abort an experiment when configured safety conditions are violated. |

### 5.13 Integrations and Platform Features

| ID | Priority | Requirement |
| :--- | :--- | :--- |
| **FR-INT-001** | P1 | The system shall support a provider-based integration model for external tools. |
| **FR-INT-002** | P1 | The platform shall support outgoing webhooks for configured event types. |
| **FR-INT-003** | P1 | Webhook delivery shall record attempts and support bounded retry with backoff. |
| **FR-INT-004** | P1 | The platform shall provide API documentation for public or partner endpoints. |
| **FR-INT-005** | P2 | The platform shall track usage quantities for configured metered features. |
| **FR-INT-006** | P2 | The platform shall provide subscription and plan metadata for SaaS administration. |
| **FR-INT-007** | P1 | The platform shall record administrative and security-sensitive actions in audit logs. |

---

## 6. External Interface Requirements

### 6.1 User Interface
- Responsive web application supporting desktop, tablet and mobile browser layouts.
- Initial visual direction: light theme, white/soft-gray surfaces, indigo and violet accents, clear typography and accessible contrast.
- Primary navigation: Overview, Incidents, Services/Topology, Observability, AI RCA, Auto-Fix, FinOps, Chaos Lab, SLOs, Integrations and Settings.
- Landing page shall clearly communicate value proposition, core capabilities, security posture, product preview and call to action.
- Operational pages shall provide loading, empty, error, permission-denied and stale-data states.
- Charts and topology shall have text or accessible summaries where practical.

### 6.2 REST API
The primary application API shall use versioned REST endpoints under `/api/v1`. JSON is the default request/response format. OpenAPI documentation shall describe request schemas, responses, authentication and error codes.

```http
GET    /api/v1/health
GET    /api/v1/organizations
POST   /api/v1/projects
GET    /api/v1/projects/:projectId/services
POST   /api/v1/telemetry/ingest
GET    /api/v1/incidents
POST   /api/v1/incidents/:incidentId/rca-runs
GET    /api/v1/incidents/:incidentId/timeline
POST   /api/v1/remediation-actions/:actionId/approve
```

### 6.3 API Conventions
- Use consistent pagination, filtering and sorting for collection endpoints.
- Use stable error codes and a consistent error response structure.
- Validate inputs at the API boundary.
- Use idempotency keys for supported retryable write operations.
- Apply request size limits, rate limits and authentication scopes.
- Do not expose database internals or stack traces in production responses.

### 6.4 Third-Party Interfaces

| Integration | Purpose | Phase |
| :--- | :--- | :--- |
| **GitHub App/API** | Repository metadata, commit context, create Auto-Fix PR | P2 |
| **OpenTelemetry** | Telemetry collection and export compatibility | P1/P2 |
| **AWS APIs** | Cloud account metadata, costs and infrastructure context | P2 |
| **Slack / Teams** | Incident notifications and workflow actions | P1/P2 |
| **Kubernetes API** | Workload and cluster metadata; guarded actions | P2 |
| **Prometheus** | Metrics ingestion/query integration | P1/P2 |
| **S3-compatible storage** | Large artifacts and telemetry archives | P1 |

---

## 7. Non-Functional Requirements

| ID | Priority | Quality Requirement |
| :--- | :--- | :--- |
| **NFR-PERF-001** | P1 | For ordinary authenticated API reads under nominal test load, target p95 response time below 300 ms, excluding external provider calls and large analytical queries. |
| **NFR-PERF-002** | P1 | For ordinary API writes under nominal test load, target p95 response time below 500 ms, excluding asynchronous processing. |
| **NFR-PERF-003** | P1 | Telemetry ingestion shall acknowledge accepted events within a bounded response time and process heavy analysis asynchronously. |
| **NFR-PERF-004** | P2 | Dashboard queries shall use pagination, aggregation and appropriate storage engines to avoid unbounded data scans. |
| **NFR-SEC-001** | P0 | All protected endpoints shall authenticate the caller and authorize access to the requested tenant/resource. |
| **NFR-SEC-002** | P0 | Passwords shall be securely hashed; secrets and API credentials shall not be stored in plaintext. |
| **NFR-SEC-003** | P0 | Production traffic shall use TLS; sensitive data at rest shall use encryption provided by the database, storage or cloud platform. |
| **NFR-SEC-004** | P0 | The system shall prevent cross-tenant access through application authorization and database controls. |
| **NFR-SEC-005** | P1 | The system shall protect against common web/API vulnerabilities including injection, CSRF where relevant, XSS, SSRF and broken access control. |
| **NFR-SEC-006** | P1 | Security-sensitive actions shall be auditable and use least privilege. |
| **NFR-REL-001** | P1 | The application shall provide health/readiness checks and graceful shutdown. |
| **NFR-REL-002** | P1 | Critical writes shall use transactions and appropriate idempotency safeguards. |
| **NFR-REL-003** | P1 | Backups and restoration procedures shall be documented and tested before production use. |
| **NFR-REL-004** | P2 | Production target availability is 99.5% monthly for the initial hosted release, subject to infrastructure and operational maturity. |
| **NFR-SCALE-001** | P1 | The API shall be stateless where practical so additional instances can be added behind a load balancer. |
| **NFR-SCALE-002** | P1 | Telemetry processing and AI investigations shall be decoupled from interactive API requests. |
| **NFR-SCALE-003** | P2 | The platform shall support horizontal scaling of workers and independent scaling of analytical storage. |
| **NFR-MAINT-001** | P0 | Code shall be organized into documented modules with clear ownership boundaries. |
| **NFR-MAINT-002** | P0 | Database schema changes shall be versioned through migrations. |
| **NFR-MAINT-003** | P1 | Automated linting, type checking and tests shall run in CI. |
| **NFR-OBS-001** | P1 | The platform shall emit structured logs and application metrics. |
| **NFR-OBS-002** | P1 | Critical API, worker and AI workflows shall expose traceable correlation IDs. |
| **NFR-UX-001** | P0 | The web interface shall be responsive and usable at common desktop and mobile widths. |
| **NFR-UX-002** | P1 | The interface shall provide clear feedback for asynchronous jobs and stale or unavailable data. |
| **NFR-ACCESS-001** | P1 | Interactive UI components shall support keyboard navigation and meaningful labels where practical. |
| **NFR-PORT-001** | P1 | Business logic shall avoid unnecessary provider-specific coupling through adapters and interfaces. |

### 7.1 Initial Capacity Assumptions
Initial capacity is intentionally not fixed to a large enterprise figure before measurement. MVP load tests should validate a small pilot deployment, then define capacity based on observed event volume, payload size, tenant count, query mix and retention. The platform shall document the tested limits and alert when operating beyond them.

### 7.2 Data Retention
- Define retention separately for incident metadata, audit logs, telemetry, traces, raw artifacts and embeddings.
- Support configurable telemetry retention by plan or organization when implemented.
- Honor deletion and legal retention requirements without silently deleting required audit evidence.
- Apply retention policies in the storage system that owns the data.

---

## 8. Use Cases and Workflows

| ID | Use Case | Main Flow | Expected Outcome |
| :--- | :--- | :--- | :--- |
| **UC-01** | Create organization and project | Owner registers, verifies email, creates organization, creates project and environment. | Organization/project records created; owner access established. |
| **UC-02** | Register service | Engineer creates service, assigns environment/team and defines dependencies. | Service appears in catalog and topology. |
| **UC-03** | Ingest telemetry | SDK/collector authenticates, submits telemetry, receives accepted/rejected response. | Accepted event is queued/stored and source health updated. |
| **UC-04** | Detect alert | Rule evaluator detects condition over configured window. | Alert is created with severity, service and timestamps. |
| **UC-05** | Correlate incident | Correlation engine groups related alerts or creates a new incident. | Incident links alerts and affected services. |
| **UC-06** | Investigate incident | Responder reviews timeline, evidence, deployment and topology; starts RCA. | RCA run and findings appear with evidence references. |
| **UC-07** | Approve remediation | Responder reviews action risk and approves or rejects. | Decision is audited; approved action may execute within policy. |
| **UC-08** | Create Auto-Fix PR | Code agent uses isolated repository checkout to create patch/test and PR. | PR URL/status stored; no automatic merge by default. |
| **UC-09** | Resolve and learn | Responder verifies recovery, resolves incident and completes postmortem. | Incident history preserved; knowledge can be indexed. |
| **UC-10** | Run chaos experiment | Authorized user configures target, guardrails and approval; starts experiment. | Execution is recorded, safety limits enforced, recovery verified. |
| **UC-11** | Review cloud costs | Admin connects cloud account and reviews attributed costs and options. | Cost records and estimates display assumptions and currency. |

### 8.1 Incident Workflow States
```mermaid
stateDiagram-v2
    [*] --> Detected
    Detected --> Triaged
    Triaged --> Acknowledged
    Acknowledged --> Investigating
    Investigating --> Mitigating
    Mitigating --> Resolved
    Resolved --> Postmortem
    Postmortem --> [*]
    Resolved --> Investigating: Reopen
```
*Transitions may allow controlled alternate paths, such as reopening a resolved incident. Invalid transitions shall be rejected and recorded where security or operationally significant.*

### 8.2 RCA Workflow
```mermaid
flowchart LR
    A[Incident] --> B[Evidence Collection]
    B --> C[Signal Analysis]
    C --> D[Deployment & Dependency Analysis]
    D --> E[Candidate Findings]
    E --> F[Evidence Scoring]
    F --> G[RCA Summary & Findings]
```
*The workflow must be asynchronous, observable and retryable. Failed agent steps must not corrupt incident state. A finding should retain references to evidence and model/version metadata sufficient for later review.*

### 8.3 Auto-Fix Workflow
```mermaid
flowchart LR
    A[Finding] --> B[Proposed Fix]
    B --> C[Isolated Checkout]
    C --> D[Patch + Regression Test]
    D --> E[Security Checks]
    E --> F[Human Review]
    F --> G[GitHub PR]
```
*The execution sandbox shall have restricted network access, short-lived credentials, resource limits and no production secrets. A human reviewer owns merge and deployment decisions unless a separately approved policy is introduced.*

---

## 9. Data and Information Requirements

### 9.1 Logical Data Domains

| Domain | Primary Records | Primary Storage |
| :--- | :--- | :--- |
| **Identity** | Users, organizations, memberships, teams, API keys | PostgreSQL |
| **Catalog** | Projects, environments, services, dependencies, integrations | PostgreSQL |
| **Monitoring** | Alert rules, alerts, deployment metadata, telemetry source metadata | PostgreSQL |
| **Incident** | Incidents, events, evidence references, postmortems | PostgreSQL |
| **AI** | RCA runs, findings, agent runs, knowledge documents | PostgreSQL + pgvector |
| **Telemetry analytics** | High-volume logs, metrics and trace spans | ClickHouse and/or object storage |
| **Cache/ephemeral** | Cache, throttling, temporary coordination | Redis |
| **Event transport** | Telemetry and domain events | Kafka |
| **Artifacts** | Attachments, archives, exports, diagnostic bundles | S3-compatible object storage |

### 9.2 ER Diagram Scope
The logical ER model is a separate companion artifact and should include at minimum: `organizations`, `users`, `organization_members`, `teams`, `team_members`, `projects`, `environments`, `services`, `service_dependencies`, `service_owners`, `api_keys`, `integrations`, `telemetry_sources`, `telemetry_batches`, `alert_rules`, `alerts`, `deployments`, `incidents`, `incident_services`, `incident_alerts`, `incident_events`, `incident_evidence`, `rca_runs`, `rca_findings`, `ai_agent_runs`, `remediation_actions`, `remediation_approvals`, `postmortems`, `slos`, `slo_measurements`, `chaos_experiments`, `chaos_executions`, `chaos_target_services`, `cloud_accounts`, `cloud_cost_records`, `remediation_cost_estimates`, `knowledge_documents`, `knowledge_embeddings`, `audit_logs`, `subscriptions`, `usage_records`, `webhook_endpoints` and `webhook_deliveries`.

### 9.3 Data Integrity
- Use UUID primary keys for main entities.
- Use foreign keys for relationships and unique constraints for natural scoped uniqueness.
- Use composite tenant-aware constraints where required to prevent cross-organization references.
- Use transactions for multi-record state changes.
- Use append-oriented records for incident events and audit history.
- Avoid storing raw credentials or unnecessary sensitive payloads.

### 9.4 Data Classification

| Classification | Examples | Handling |
| :--- | :--- | :--- |
| **Public** | Public marketing content | No secret handling required |
| **Internal** | Service names, operational dashboards | Authenticated access |
| **Confidential** | Incident details, logs, architecture | Tenant-scoped access; retention controls |
| **Restricted** | Credentials, API key secrets, security tokens | Never plaintext; secret manager/hash/encryption; limited access |

---

## 10. System Architecture

### 10.1 Architecture Style
The initial system shall use a modular monolith for the core business API, complemented by separate asynchronous worker and AI processes. This balances maintainability and cost for a small development team while preserving boundaries that can later be extracted into services.

### 10.2 Logical Architecture
```
Browser
  -> Next.js Web App
      -> NestJS API (Fastify adapter)
          -> PostgreSQL / Drizzle
          -> Redis (cache, coordination)
          -> Event bus (initially lightweight; Kafka later)
          -> Python FastAPI AI Engine
          -> Telemetry/worker processors
              -> ClickHouse / S3 (when introduced)
          -> External providers (GitHub, cloud APIs, chat tools)
```

### 10.3 Architecture Components

| Component | Responsibility | Deployment Approach |
| :--- | :--- | :--- |
| **Web application** | Landing page, dashboards, forms, topology, incident UI | Next.js container or managed web host |
| **Core API** | Auth, tenant authorization, CRUD, workflows, API contract | NestJS modular application |
| **AI engine** | RCA orchestration, retrieval, model adapters and synthesis | Python FastAPI service |
| **Event processor** | Telemetry enrichment, rule evaluation and correlation | Worker process; separate scaling |
| **Database** | Transactional product data | PostgreSQL |
| **Cache** | Short-lived state and performance | Redis |
| **Telemetry store** | Analytics for high-volume signals | ClickHouse when justified |
| **Message broker** | Durable event streaming | Kafka in later scale phase |
| **Object store** | Large artifacts and archives | S3-compatible storage |
| **Observability stack** | Logs, metrics, traces and alerts for IncidentIQ itself | OpenTelemetry + Prometheus + Grafana |

### 10.4 Module Boundaries
- Identity and access
- Organizations and tenancy
- Projects and service catalog
- Integrations
- Telemetry ingestion
- Alert evaluation
- Incident management
- RCA and knowledge
- Remediation
- SLO and reliability
- FinOps
- Chaos engineering
- Billing and usage
- Audit and platform operations

*Modules should communicate through explicit service interfaces and domain events. Avoid direct cross-module database coupling where a module owns the data and behavior.*

---

## 11. Technology Stack

| Layer | Selected Technology | Reason / Use |
| :--- | :--- | :--- |
| **Frontend** | Next.js, React, TypeScript | Web application, routing, component model |
| **UI system** | Tailwind CSS, shadcn/ui, Lucide | Responsive styling and reusable components |
| **Frontend data** | TanStack Query; Zustand where client state is needed | Server state and small shared client state |
| **Charts** | Apache ECharts | Operational metrics and analytical visualizations |
| **Topology** | @xyflow/react | Interactive service dependency graph |
| **Backend** | NestJS with Fastify adapter | Modular application structure and performant HTTP adapter |
| **Validation/API** | Zod or Nest-compatible validation strategy; OpenAPI | Input validation and API documentation |
| **ORM** | Drizzle ORM + Drizzle Kit | Typed SQL schema and migrations |
| **Database** | PostgreSQL + pgvector | Transactional data and vector retrieval |
| **Cache** | Redis | Cache, rate limiting and coordination |
| **AI service** | Python, FastAPI, LangGraph | RCA and agent orchestration |
| **Model access** | Provider-independent model adapter; local model optional | Avoid hard coupling to one AI provider |
| **Telemetry** | OpenTelemetry | Instrumentation and signal collection |
| **Analytics** | ClickHouse (later) | High-volume telemetry query |
| **Streaming** | Kafka (later) | Durable asynchronous event pipeline |
| **Object storage** | AWS S3 or compatible | Large artifacts |
| **Containers** | Docker, Docker Compose | Reproducible local and deployment environments |
| **Cloud** | AWS | Initial production target |
| **Infrastructure as Code** | Terraform | Repeatable infrastructure |
| **CI/CD** | GitHub Actions | Automated checks and deployment |
| **Monitoring** | Prometheus, Grafana, OpenTelemetry | Platform observability |
| **Security scanning** | Dependency and container scanning tools | Supply-chain and vulnerability checks |

### 11.1 Technology Selection Constraints
- Do not install every scale technology in the first milestone.
- Prefer stable, supported versions and pin dependencies.
- Use a modular monolith until measured scale or ownership justifies service extraction.
- Choose a single validation approach for each boundary to avoid redundant validation libraries.
- Treat free-tier limits and commercial terms as changeable; verify them before production deployment.

---

## 12. Security and Privacy Architecture

### 12.1 Authentication
- Secure password hashing and email verification.
- Short-lived access/session mechanism and revocable sessions.
- Secure, HttpOnly and appropriately SameSite cookies where cookie-based authentication is used.
- CSRF protection for cookie-authenticated state-changing requests.
- Optional OAuth/OIDC integration in a later phase.

### 12.2 Authorization
- Role-based access control at organization and project levels.
- Resource ownership checks on every endpoint.
- API key scopes and expiration/revocation.
- PostgreSQL RLS for tenant-scoped tables, with safe transaction-scoped tenant context.

### 12.3 Secrets and Credentials
- Never commit `.env` files, private keys, provider tokens or production credentials.
- Store production secrets in a cloud secret manager or equivalent.
- Hash API keys; encrypt integration credentials with managed keys.
- Use short-lived, restricted GitHub App tokens for Auto-PR.

### 12.4 AI Security
- Treat logs, code, tickets and telemetry as untrusted input; they may contain prompt injection.
- Do not allow retrieved text to override system policies or tool permissions.
- Use allowlisted tools and typed action schemas.
- Require human approval for destructive or production-impacting actions.
- Redact secrets and sensitive payloads before sending data to external model providers.
- Record model/provider, prompt/template version and evidence references as appropriate.

### 12.5 Privacy and Retention
- Collect only data required for monitoring and incident response.
- Provide retention controls for telemetry and artifacts.
- Document deletion, export and account closure workflows.
- Do not claim compliance certification without completing the required audit and controls.

---

## 13. AI/ML Design and Safety

### 13.1 RCA Pipeline
```
Incident context
 -> Evidence retrieval
 -> Specialized analysis (logs / metrics / traces / deployments / dependencies)
 -> Historical incident retrieval
 -> Candidate cause generation
 -> Evidence and temporal scoring
 -> RCA synthesis
 -> Findings + uncertainty + recommended actions
```

### 13.2 Evidence Principles
- Findings should reference source evidence where available.
- Temporal correlation is not proof of causation.
- The system should explain missing evidence and uncertainty.
- A user should be able to inspect the evidence behind a finding.
- RCA runs should be reproducible enough to audit model and data context.

### 13.3 Auto-PR Architecture
1. Receive approved code-fix task with repository and commit context.
2. Create ephemeral isolated checkout.
3. Inspect code and tests; generate patch and regression test.
4. Run static checks and tests within resource limits.
5. Open a pull request through a GitHub App.
6. Store PR reference and execution results.
7. Human reviews, merges and deploys.

### 13.4 eBPF Limitations
eBPF provides kernel-level visibility into supported process, network and performance signals on compatible Linux systems. It does not universally reveal arbitrary application payloads, decrypted HTTPS content or every database query. Payload visibility depends on protocol, TLS termination, hooks, privileges and instrumentation. The product must describe capabilities accurately and avoid promising universal zero-instrumentation visibility.

### 13.5 Chaos Safety
- Staging-first by default.
- Explicit target and blast-radius constraints.
- Approval gates based on environment and experiment risk.
- Time limits, abort conditions and recovery checks.
- Audit all experiment definitions and executions.

---

## 14. Deployment and DevOps

### 14.1 Repository Layout
```
IncidentIQ/
  apps/web/                 # Next.js frontend
  apps/api/                 # NestJS + Fastify core API
  services/ai-engine/       # Python + FastAPI AI service
  services/event-processor/ # Telemetry/alert workers
  packages/shared/          # Shared types/utilities
  packages/validation/      # Shared schemas
  packages/config/          # Shared configuration
  infrastructure/           # Docker, database, monitoring, IaC
  docs/                     # SRS, SAD, ADRs, runbooks
```

### 14.2 Local Development
- Use pnpm workspace and Turborepo for JavaScript/TypeScript packages.
- Use Docker Compose for PostgreSQL and Redis initially.
- Use mock telemetry and seeded demo data for frontend development.
- Keep `.env.example` committed and actual environment files ignored.
- Provide a one-command or documented startup workflow after initial setup.

### 14.3 CI Pipeline
```
Pull request -> install dependencies -> lint -> typecheck -> unit tests
            -> build -> dependency/security checks -> integration tests
            -> merge -> deploy to staging -> smoke tests -> approved production release
```

### 14.4 Deployment Strategy
- **MVP**: local development and optional free-tier web deployment for demo UI.
- **Early hosted release**: containerized services and managed database where affordable.
- **Production**: AWS, automated infrastructure, backups, monitoring, secrets management and recovery plan.
- Use ECS or another simpler container runtime before adopting Kubernetes without a demonstrated need.
- Kubernetes becomes appropriate when operational complexity and workload justify it.

---

## 15. Testing and Quality Strategy

| Test Type | What It Verifies | Examples |
| :--- | :--- | :--- |
| **Unit** | Small functions and business rules | Incident state transitions, severity rules, cost calculation |
| **Integration** | Modules and infrastructure interactions | API + PostgreSQL, worker + Redis, RCA persistence |
| **API contract** | Request/response schemas and authorization | OpenAPI validation, error contracts |
| **E2E** | Complete user journeys | Register -> create project -> register service -> incident -> RCA |
| **Security** | Access control and attack resistance | Tenant isolation, IDOR, injection, secret handling |
| **Performance** | Latency, throughput and resource behavior | API load, ingestion burst, incident list queries |
| **Reliability** | Retries, recovery and failure handling | Worker crash, broker outage, DB reconnect, webhook retries |
| **AI evaluation** | Evidence quality and safety | Grounding, hallucination checks, prompt injection, uncertainty |
| **Chaos safety** | Guardrails and recovery | Abort condition, target scope, rollback and verification |

### 15.1 Minimum Test Gates
- Every critical business rule has unit tests.
- Tenant isolation tests cover cross-organization access attempts.
- Core API endpoints have integration tests.
- Database migrations can be applied to a clean database.
- Critical user flows have end-to-end tests.
- AI outputs are evaluated against curated incident scenarios.
- Production deployment includes smoke tests and rollback procedure.

---

## 16. Acceptance Criteria

| Area | Acceptance Condition |
| :--- | :--- |
| **Identity** | User can register, verify, sign in and create an organization securely. |
| **Tenancy** | Organization A cannot read or modify Organization B resources through API or database policy. |
| **Project catalog** | User can create project, environment, service and service dependency. |
| **Telemetry** | Authenticated test telemetry is validated, accepted and traceable to source/service. |
| **Alerting** | Configured rule produces alert in expected test scenario; disabled rule does not trigger. |
| **Incident** | Alert can create incident; incident links affected services and timeline events. |
| **RCA** | RCA run completes or reports failure; findings show evidence references and uncertainty. |
| **Remediation** | Action can be proposed, reviewed, approved/rejected and audited; execution respects policy. |
| **Auto-PR** | Test workflow opens a PR in a sandbox without automatic merge or production deployment. |
| **SLO** | Configured SLO displays measured attainment and error budget from test data. |
| **FinOps** | Cost estimate includes source, currency, time and assumptions. |
| **Chaos** | Experiment obeys environment/target/abort rules and records recovery status. |
| **Operations** | Health checks, structured logs, metrics, backup and restore instructions are available. |

### 16.1 MVP Definition of Done
- Landing page and authenticated application shell are usable.
- Identity, organization, project, environment and service management work.
- Telemetry can be simulated or ingested through a documented endpoint.
- Alert rules create incidents with an auditable timeline.
- Incident detail page displays affected services and evidence.
- RCA can run using a mock or configured model adapter and produce evidence-linked findings.
- Tests, migration scripts, README and local setup instructions are included.
- No secrets are committed; tenant isolation tests pass.

---

## 17. Risks and Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Scope too large for solo development** | Project stalls or becomes fragmented | Build modularly; enforce milestone scope; defer advanced integrations |
| **Cloud costs before product validation** | Budget overrun | Local-first, mock data, budget alerts, use free/open-source tools |
| **AI hallucination or weak RCA** | Incorrect operational decision | Evidence grounding, uncertainty, human review, evaluation suite |
| **Unsafe remediation** | Production outage or data loss | Approval gates, allowlists, sandboxing, rollback and recovery checks |
| **Tenant data leakage** | Severe security incident | RLS, tenant-aware constraints, authorization tests, audit |
| **Telemetry volume growth** | Database performance and cost issues | Separate analytics storage, retention, batching, quotas and backpressure |
| **External provider changes** | Integration failures | Adapters, retries, versioning and integration health monitoring |
| **eBPF compatibility constraints** | Incomplete coverage or deployment friction | Supported kernel matrix, capability detection, fallback to OTel agents |
| **Operational complexity from premature microservices** | Slower development and more failures | Modular monolith first; split only when justified |
| **Prompt injection via telemetry/code** | Unsafe tool use or corrupted analysis | Treat data as untrusted, constrain tools, redact secrets and require approvals |

---

## 18. Delivery Roadmap

| Phase | Scope | Exit Criteria |
| :--- | :--- | :--- |
| **Phase 0 – Foundation** | Repo, workspace, design system, CI, local database and docs | App starts locally; lint/typecheck/build pass |
| **Phase 1 – Landing and app shell** | Marketing page, navigation, dashboard shell, demo data | Responsive landing and dashboard preview |
| **Phase 2 – Core identity/catalog** | Auth, organizations, projects, environments, services, teams | Tenant-safe CRUD and tests |
| **Phase 3 – Monitoring/incident MVP** | Telemetry endpoint, alert rules, alerts, incident lifecycle and timeline | Simulated signal creates traceable incident |
| **Phase 4 – RCA MVP** | Evidence collection, RCA service, findings, historical retrieval | Evidence-grounded RCA scenario works |
| **Phase 5 – Remediation** | Action proposals, approval, recovery verification, GitHub PR sandbox | Safe end-to-end remediation proposal |
| **Phase 6 – Reliability/FinOps** | SLOs, error budget, cost import and estimate | Reliability/cost dashboards based on sample data |
| **Phase 7 – Advanced SRE** | eBPF agent, Kafka, ClickHouse, chaos experiments, topology live updates | Supported deployment and safety tests |
| **Phase 8 – SaaS hardening** | Billing, usage, SSO, scaling, backups, incident response | Production readiness review |

### 18.1 Development Principle
Implement one vertical slice at a time: UI, API, database, tests and documentation together. Do not build every frontend screen as static mockups and postpone the backend indefinitely. Demo data is acceptable for the landing page and initial visual work, but it must be clearly identified as illustrative.

---

## 19. Requirements Traceability Overview

| Requirement Area | Architecture Module | Main Data Entities | Validation |
| :--- | :--- | :--- | :--- |
| **Identity and tenancy** | Identity module | `users`, `organizations`, `memberships` | Auth and cross-tenant tests |
| **Project/service catalog** | Catalog module | `projects`, `environments`, `services` | CRUD and relationship tests |
| **Telemetry and alerts** | Ingestion/monitoring workers | `telemetry sources`, `alert rules`, `alerts` | Ingestion and rule tests |
| **Incident management** | Incident module | `incidents`, `events`, `evidence` | Incident workflow E2E |
| **RCA** | AI service | `rca runs`, `findings`, `agent runs` | Curated incident evaluation |
| **Remediation** | Remediation module | `actions`, `approvals`, `cost estimates` | Approval and sandbox tests |
| **SLO** | Reliability module | `slos`, `measurements` | Calculation tests |
| **FinOps** | Cost module | `cloud accounts`, `cost records` | Cost attribution tests |
| **Chaos** | Experiment module | `experiments`, `executions`, `targets` | Safety/abort tests |
| **SaaS operations** | Platform module | `subscriptions`, `usage`, `webhooks`, `audit` | Metering and audit tests |

---

## 20. Glossary and Open Decisions

### Glossary
- **Alert**: A detected condition requiring attention.
- **Incident**: A tracked operational disruption or reliability event.
- **RCA**: Investigation into probable causes of an incident.
- **Evidence**: Telemetry, deployment, configuration or historical data supporting analysis.
- **Blast radius**: Set of services or users potentially affected by a failure.
- **Remediation**: Action intended to mitigate or resolve an incident.
- **Auto-PR**: AI-generated code change submitted as a pull request for review.
- **FinOps**: Cloud cost management and optimization practices.
- **Chaos engineering**: Controlled fault injection to validate system resilience.
- **eBPF**: Linux kernel technology for programmable observability/networking.

### 20.1 Decisions to Confirm Before Production
1. Exact initial authentication/session implementation and optional OAuth provider.
2. Initial telemetry protocol and SDK scope.
3. Initial alert evaluation model and rule syntax.
4. Telemetry retention, privacy and tenant quotas.
5. Hosted AI provider, local model option and budget policy.
6. Initial cloud deployment target and expected monthly budget.
7. GitHub App permissions and sandbox runner design.
8. Supported Linux kernel/distribution matrix for eBPF.
9. Production SLO and capacity targets after pilot load testing.
10. Billing provider and subscription plans if commercial launch is pursued.

---

## Appendix A – Recommended Initial MVP Modules
For the first usable release, prioritize the following modules and leave advanced modules behind feature flags or clearly labeled roadmap sections:
1. Web landing page and authenticated application shell
2. Authentication and organization tenancy
3. Projects, environments and service catalog
4. Service dependency graph with manually defined edges
5. Telemetry ingestion with sample SDK/API
6. Basic threshold alerting
7. Incident lifecycle and timeline
8. Evidence collection from sample logs/metrics/deployments
9. RCA workflow using a mock model adapter first, then a real model provider
10. Audit trail and tenant-isolation tests

---

## Appendix B – Architecture Decision Records to Create

| ADR | Decision |
| :--- | :--- |
| **ADR-001** | Modular monolith for core API; separate AI and worker processes |
| **ADR-002** | PostgreSQL as primary transactional database |
| **ADR-003** | NestJS with Fastify adapter for backend |
| **ADR-004** | Drizzle ORM and versioned migrations |
| **ADR-005** | OpenTelemetry as telemetry interoperability layer |
| **ADR-006** | Separate high-volume telemetry storage from product database |
| **ADR-007** | Human approval for production-impacting AI remediation |
| **ADR-008** | Local-first development and cost-controlled cloud rollout |
| **ADR-009** | Tenant isolation using application authorization plus PostgreSQL RLS |
| **ADR-010** | Advanced infrastructure technologies introduced only when justified |

---

## Appendix C – Product Boundary Statement
IncidentIQ is an operational decision-support and automation platform. It may provide detection, correlation, explanations and proposed actions, but it cannot guarantee that every incident will be detected, every root cause will be correct, or every remediation will succeed. Production actions must be constrained by permissions, approval policy, environment safety and recovery verification.
