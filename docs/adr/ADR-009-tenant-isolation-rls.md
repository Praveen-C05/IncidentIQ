# ADR-009: Tenant Isolation Using Application Authorization plus PostgreSQL RLS

## Status
Accepted

## Context
IncidentIQ is a multi-tenant enterprise SaaS platform. A data leak across customer organizations is a catastrophic security failure. Relying solely on application-level `WHERE organization_id = ?` filters is error-prone.

## Decision
We implement **defense-in-depth tenant isolation**:

1. **Application-level validation**: NestJS guards and interceptors validate caller membership, role, and extract `organizationId` from authenticated sessions/tokens.
2. **Database-level isolation (Row-Level Security - RLS)**: Tenant-scoped PostgreSQL tables enable RLS policies enforcing `tenant_id = current_setting('app.current_tenant_id')`.
3. **Database schema constraints**: Composite foreign keys and unique constraints include `organization_id` to prevent cross-tenant object linking.
4. **Automated verification**: CI test suites include automated tests that deliberately attempt cross-tenant reads and mutations to verify rejection at both API and database layers.

## Consequences
- **Positive**: Strong mathematical guarantee against data leakage, even if an application query omits an explicit filter.
- **Negative**: Database connection pooling must properly set and reset transaction-scoped session variables (`SET LOCAL app.current_tenant_id`) to prevent connection pollution.
