# ADR-005: OpenTelemetry as Telemetry Interoperability Layer

## Status
Accepted

## Context
Observability tools often suffer from proprietary vendor lock-in. IncidentIQ must ingest and correlate operational signals (traces, metrics, logs) from various languages, platforms, and customer stacks without forcing proprietary agent installation.

## Decision
We adopt **OpenTelemetry (OTel)** as the core telemetry standard and interoperability layer.

- IncidentIQ will provide an OpenTelemetry-compatible ingestion endpoint (`/api/v1/telemetry/ingest` and OTLP receivers).
- Standard OTLP schemas (traces, metrics, logs) are supported natively or via lightweight transformation adapters.
- Internal IncidentIQ services will themselves be instrumented using OpenTelemetry SDKs for distributed tracing and metrics.

## Consequences
- **Positive**: Standards-compliant, compatible with CNCF ecosystem, customer adoption is frictionless using standard OTel collectors.
- **Negative**: OTel payload schemas can be verbose; requires serialization and validation safeguards to prevent ingestion bottlenecks.
