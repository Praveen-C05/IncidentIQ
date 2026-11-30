# ADR-003: NestJS with Fastify Adapter for Backend

## Status
Accepted

## Context
The core API requires strong structural conventions, modular dependency injection, first-class TypeScript support, OpenAPI auto-generation, and high HTTP throughput for API interactions and ingestion bursts.

## Decision
We choose **NestJS** configured with the **Fastify** HTTP adapter (`@nestjs/platform-fastify`) for `apps/api`.

- Fastify provides 2x-3x higher raw throughput and lower latency than Express.
- NestJS modules map directly to our domain boundaries (Identity, Catalog, Incidents, Alerts, Integrations, Audit).
- Guards and interceptors provide uniform enforcement of tenant context, RBAC, and correlation IDs.

## Consequences
- **Positive**: Highly structured, maintainable codebase suited for multi-developer growth; built-in OpenAPI integration; superior performance on I/O-heavy endpoints.
- **Negative**: Slight learning curve around NestJS dependency injection patterns and Fastify-specific middleware nuances compared to standard Express.
