# ADR-004: Drizzle ORM and Versioned Migrations

## Status
Accepted

## Context
TypeScript type safety across database queries is critical to prevent runtime failures and tenant leaks. Traditional heavy ORMs (like Prisma or TypeORM) introduce runtime query overhead, cold start penalties, or rigid abstraction layers over SQL.

## Decision
We select **Drizzle ORM** paired with **Drizzle Kit** for schema definition, database queries, and versioned migrations.

- Drizzle provides zero-overhead, SQL-like query builders with full TypeScript inference.
- Schema definitions in TypeScript serve as the single source of truth for database structures and can be integrated with Zod validation.
- Drizzle Kit manages deterministic SQL migrations checked into Git under `infrastructure/migrations` or package directory.

## Consequences
- **Positive**: Exceptional runtime performance, transparent SQL queries, full support for PostgreSQL-specific features (RLS, pgvector, custom types), fast typechecking.
- **Negative**: Requires engineers to write SQL-adjacent constructs rather than relying on automated deep relation cascades provided by heavier ORMs.
