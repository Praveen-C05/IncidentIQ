# ADR-008: Local-First Development and Cost-Controlled Cloud Rollout

## Status
Accepted

## Context
The project is initially developed by a small/single-developer team. Heavy cloud dependencies, expensive managed services, and complex cloud-only components incur high cloud costs and slow down the development feedback loop.

## Decision
We mandate a **local-first development model**:

- The entire stack must be runnable locally using Docker Compose (PostgreSQL with pgvector, Redis, mock telemetry generators).
- Mock adapters allow testing external integrations (GitHub, AWS, Slack, AI LLMs) without cloud spend or API credentials.
- Cloud deployment (AWS ECS/Terraform) is prepared as a repeatable target but introduced only when testing or hosted pilots require it.

## Consequences
- **Positive**: Zero mandatory cloud costs during early development, instant offline developer iteration, simplified unit/integration testing.
- **Negative**: Developers must maintain dockerized local services and mock adapters in sync with production configurations.
