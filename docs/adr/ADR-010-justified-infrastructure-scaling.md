# ADR-010: Advanced Infrastructure Technologies Introduced Only When Justified

## Status
Accepted

## Context
Enterprise architecture blueprints often prescribe distributed messaging systems (Kafka), distributed analytical databases (ClickHouse), service meshes, and Kubernetes (EKS) from day one. In early phases, these technologies dramatically increase cognitive burden, maintenance overhead, and operational failure modes without real workload justification.

## Decision
We defer heavy infrastructure components until measurable thresholds are reached:

- **Message broker**: Lightweight in-memory / Redis streams initially; Apache Kafka introduced only when high-throughput durable multi-consumer streaming is required.
- **Analytical store**: PostgreSQL with partitioning initially; ClickHouse introduced when telemetry volume exceeds PostgreSQL sustained write or query targets.
- **Compute orchestration**: Docker Compose for local development and AWS ECS for early hosted environments; Kubernetes (EKS) introduced only when microservice extraction and operational scale demand it.

## Consequences
- **Positive**: Maximizes velocity on product features (RCA, correlation, incident management, UI), minimizes infrastructure bills, reduces operational complexity.
- **Negative**: Requires clean abstraction layers (e.g. event bus interfaces) so early implementations can be swapped without rewriting business logic.
