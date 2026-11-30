# ADR-006: Separate High-Volume Telemetry Storage from Product Database

## Status
Accepted

## Context
Operational signals produce orders of magnitude more write volume than transactional entities (users, services, incidents). Writing millions of raw spans or log lines directly into the transactional PostgreSQL database leads to table bloat, index thrashing, and degraded query performance for incident responders.

## Decision
We separate **operational telemetry analytics** from the **transactional business store**:

- PostgreSQL stores service catalog, alert rules, alert instances, incidents, timeline events, evidence summaries, and audit logs.
- High-volume telemetry (raw spans, raw logs, time-series metrics) will be routed to columnar/time-series storage (ClickHouse and/or S3-compatible cold object storage) as scale demands.
- For MVP/local development, telemetry events are buffered and stored in scoped PostgreSQL tables or local storage with strict retention pruning.

## Consequences
- **Positive**: Protects core transactional performance, enables cost-effective data tiering and long-term retention.
- **Negative**: Requires dual-path querying when an incident responder inspects raw deep telemetry alongside incident metadata.
