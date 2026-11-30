# ADR-002: PostgreSQL as Primary Transactional Database

## Status
Accepted

## Context
IncidentIQ manages complex relational entities including organizations, teams, projects, environments, services, dependencies, incidents, alerts, and audit logs. In addition, historical incident analysis requires vector embeddings for semantic search. Managing separate relational and vector databases increases operational footprint.

## Decision
We select **PostgreSQL** (version 16+) with the `pgvector` extension as the primary transactional datastore.

- Relational integrity, foreign keys, and composite uniqueness constraints protect tenant boundaries.
- Row-Level Security (RLS) provides kernel-level data isolation between tenants.
- `pgvector` handles embedding storage and cosine similarity search for historical incident postmortems without requiring a dedicated vector database during initial phases.

## Consequences
- **Positive**: ACID compliance, rich ecosystem, unified backups, zero separate operational burden for vector storage in early stages, robust JSONB support for semi-structured metadata.
- **Negative**: High-volume telemetry (millions of metrics/logs/spans per minute) will eventually strain PostgreSQL write throughput, necessitating dedicated analytical storage (e.g., ClickHouse) as workload dictates (see ADR-006).
