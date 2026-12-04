import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after, before } from 'node:test';
import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq, inArray, sql } from 'drizzle-orm';
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { DatabaseService } from './database.service';
import * as schema from './schema';

/**
 * Live PostgreSQL Row-Level Security, Composite FK, and Connection Pooling Tests.
 *
 * Requires Step 3 cutover prerequisites:
 *   - APP_DATABASE_URL pointing to the non-superuser `incidentiq_app` role
 *   - AUTH_DATABASE_URL pointing to the non-superuser `incidentiq_auth` role
 *   - IDENTITY_DATABASE_URL pointing to the non-superuser `incidentiq_identity` role
 *   - DATABASE_MIGRATION_URL (or DATABASE_URL) used ONLY for isolated test-fixture cleanup
 *   - Migration 0001 applied and runtime grants executed
 *
 * Note: Every expected PostgreSQL error (42501, 23503, 23505, 23514) runs inside
 * its own isolated transaction so an aborted transaction (25P02) never invalidates
 * subsequent assertions.
 */
const appDatabaseUrl = process.env.APP_DATABASE_URL;
const authDatabaseUrl = process.env.AUTH_DATABASE_URL;
const identityDatabaseUrl = process.env.IDENTITY_DATABASE_URL;
const adminDatabaseUrl =
  process.env.DATABASE_MIGRATION_URL || process.env.DATABASE_URL;

let adminSql: postgres.Sql | undefined;
let adminDb: PostgresJsDatabase<typeof schema> | undefined;
let appSqlPool1: postgres.Sql | undefined;
let appDbService: DatabaseService | undefined;

const createdOrgIds: string[] = [];
const createdUserIds: string[] = [];

function getPgCode(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') {
    return undefined;
  }
  const e = err as { code?: unknown; cause?: { code?: unknown } };
  const code = e.code ?? e.cause?.code;
  return typeof code === 'string' ? code : undefined;
}

if (!appDatabaseUrl) {
  test(
    'RLS integration suite requires APP_DATABASE_URL (incidentiq_app) after Step 3 provisioning',
    {
      skip: 'APP_DATABASE_URL is not set; skipping live incidentiq_app RLS tests until Step 3 cutover.',
    },
    () => undefined,
  );
} else {
  before(async () => {
    if (!adminDatabaseUrl) {
      throw new Error(
        'DATABASE_MIGRATION_URL or DATABASE_URL is required for test fixture cleanup.',
      );
    }

    if (!authDatabaseUrl || !identityDatabaseUrl) {
      throw new Error(
        'AUTH_DATABASE_URL and IDENTITY_DATABASE_URL are required alongside APP_DATABASE_URL for role isolation verification.',
      );
    }

    adminSql = postgres(adminDatabaseUrl, { max: 2 });
    adminDb = drizzle(adminSql, { schema });

    // Initialize DatabaseService explicitly with incidentiq_app (DATABASE_URL),
    // incidentiq_auth (AUTH_DATABASE_URL), and incidentiq_identity (IDENTITY_DATABASE_URL).
    appDbService = new DatabaseService({
      get: (key: string) => {
        if (key === 'DATABASE_URL') return appDatabaseUrl;
        if (key === 'AUTH_DATABASE_URL') return authDatabaseUrl;
        if (key === 'IDENTITY_DATABASE_URL') return identityDatabaseUrl;
        return undefined;
      },
    } as unknown as ConfigService);
    await appDbService.onModuleInit();

    // Dedicated single-connection pool (max: 1) to test pooled context leakage.
    appSqlPool1 = postgres(appDatabaseUrl, { max: 1 });
  });

  after(async () => {
    try {
      if (adminDb && createdOrgIds.length > 0) {
        await adminDb
          .delete(schema.organizations)
          .where(inArray(schema.organizations.id, createdOrgIds));
      }
      if (adminDb && createdUserIds.length > 0) {
        await adminDb
          .delete(schema.users)
          .where(inArray(schema.users.id, createdUserIds));
      }
    } finally {
      await Promise.allSettled([
        appDbService ? appDbService.onModuleDestroy() : Promise.resolve(),
        appSqlPool1 ? appSqlPool1.end() : Promise.resolve(),
        adminSql ? adminSql.end() : Promise.resolve(),
      ]);
    }
  });

  test('incidentiq_app runtime role is non-superuser, NOBYPASSRLS, owns 0 tables, and lacks DDL/drizzle privileges', async () => {
    assert.ok(appDbService);

    const roleInfo = await appDbService.db.execute(sql`
      SELECT
        current_user AS active_role,
        rolsuper,
        rolcreaterole,
        rolcreatedb,
        rolinherit,
        rolbypassrls
      FROM pg_roles
      WHERE rolname = current_user
    `);

    const row = roleInfo[0] as Record<string, unknown>;
    assert.equal(row.active_role, 'incidentiq_app');
    assert.equal(row.rolsuper, false);
    assert.equal(row.rolcreaterole, false);
    assert.equal(row.rolcreatedb, false);
    assert.equal(row.rolinherit, false);
    assert.equal(row.rolbypassrls, false);

    const ownedTables = await appDbService.db.execute(sql`
      SELECT COUNT(*)::int AS count
      FROM pg_tables
      WHERE schemaname = 'public' AND tableowner = 'incidentiq_app'
    `);
    assert.equal((ownedTables[0] as { count: number }).count, 0);

    await assert.rejects(
      () =>
        appDbService!.db.execute(
          sql`SELECT * FROM drizzle.__drizzle_migrations LIMIT 1`,
        ),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () =>
        appDbService!.db.execute(
          sql`CREATE TABLE public.rls_unauthorized_table (id uuid)`,
        ),
      (err) => getPgCode(err) === '42501',
    );
  });

  test('incidentiq_app has zero identity-table access; incidentiq_auth and incidentiq_identity enforce strict role boundaries', async () => {
    assert.ok(appDbService);

    const suffix = randomUUID().slice(0, 8);
    const email = `rls-auth-${suffix}@example.com`;
    const sentinelHash = '$argon2id$v=19$m=65536,t=3,p=4$test_salt$test_hash';

    // 1. incidentiq_identity creates users with explicit permitted columns only
    const [createdUserRow] = await appDbService.identityDb.execute<{
      id: string;
      email: string;
      full_name: string;
      is_email_verified: boolean;
      avatar_url: string | null;
      created_at: Date | string;
    }>(sql`
      INSERT INTO public.users (email, password_hash, full_name)
      VALUES (${email}, ${sentinelHash}, ${'RLS Credential Test User'})
      RETURNING id, email, full_name, is_email_verified, avatar_url, created_at
    `);
    const createdUser = {
      id: createdUserRow.id,
      email: createdUserRow.email,
      fullName: createdUserRow.full_name,
      isEmailVerified: createdUserRow.is_email_verified,
      avatarUrl: createdUserRow.avatar_url,
      createdAt: createdUserRow.created_at,
    };
    createdUserIds.push(createdUser.id);
    assert.equal(createdUser.isEmailVerified, false);

    // 2. incidentiq_app has ZERO access to users, organizations, or organization_members (42501)
    await assert.rejects(
      () =>
        appDbService!.db.execute(
          sql`SELECT id FROM public.users WHERE id = ${createdUser.id}`,
        ),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () =>
        appDbService!.db.execute(
          sql`SELECT password_hash FROM public.users WHERE id = ${createdUser.id}`,
        ),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () => appDbService!.db.execute(sql`SELECT id FROM public.organizations LIMIT 1`),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () =>
        appDbService!.db.execute(
          sql`SELECT organization_id FROM public.organization_members LIMIT 1`,
        ),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () =>
        appDbService!.db.execute(sql`
          INSERT INTO public.organization_members (organization_id, user_id, role)
          VALUES (${randomUUID()}, ${createdUser.id}, ${'ORGANIZATION_OWNER'})
        `),
      (err) => getPgCode(err) === '42501',
    );

    // 3. incidentiq_app cannot escalate via SET ROLE to auth or identity roles
    await assert.rejects(
      () => appDbService!.db.execute(sql`SET ROLE incidentiq_auth_reader`),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () => appDbService!.db.execute(sql`SET ROLE incidentiq_identity_access`),
      (err) => getPgCode(err) === '42501',
    );

    // 4. No SECURITY DEFINER functions exist in public; app_current_organization_id is SECURITY INVOKER
    const fnRows = await appDbService.db.execute(sql`
      SELECT proname, prosecdef
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND (p.proname = 'app_current_organization_id' OR p.prosecdef)
    `);
    assert.equal(fnRows.length, 1);
    assert.equal((fnRows[0] as Record<string, unknown>).proname, 'app_current_organization_id');
    assert.equal((fnRows[0] as Record<string, unknown>).prosecdef, false);

    // 5. incidentiq_identity can read safe user columns, but cannot read password_hash or domain tables or forge is_email_verified
    const [safeRow] = await appDbService.identityDb
      .select({
        id: schema.users.id,
        email: schema.users.email,
        fullName: schema.users.fullName,
        isEmailVerified: schema.users.isEmailVerified,
        avatarUrl: schema.users.avatarUrl,
        createdAt: schema.users.createdAt,
      })
      .from(schema.users)
      .where(eq(schema.users.id, createdUser.id))
      .limit(1);
    assert.equal(safeRow.id, createdUser.id);
    assert.equal(safeRow.email, email);

    await assert.rejects(
      () =>
        appDbService!.identityDb.execute(
          sql`SELECT password_hash FROM public.users WHERE id = ${createdUser.id}`,
        ),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () =>
        appDbService!.identityDb.execute(sql`
          INSERT INTO public.users (email, password_hash, full_name, is_email_verified)
          VALUES (${`forged-verified-${suffix}@example.com`}, ${sentinelHash}, ${'Forged Verified'}, ${true})
        `),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () =>
        appDbService!.identityDb.execute(sql`
          INSERT INTO public.users (id, email, password_hash, full_name)
          VALUES (${randomUUID()}, ${`forged-id-${suffix}@example.com`}, ${sentinelHash}, ${'Forged ID'})
        `),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () =>
        appDbService!.identityDb.execute(sql`
          INSERT INTO public.organizations (id, name, slug, plan)
          VALUES (${randomUUID()}, ${'Forged Org'}, ${`forged-org-${suffix}`}, ${'FREE'})
        `),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () =>
        appDbService!.identityDb.execute(sql`
          INSERT INTO public.organization_members (organization_id, user_id, role, created_at)
          VALUES (${randomUUID()}, ${createdUser.id}, ${'VIEWER'}, NOW())
        `),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () => appDbService!.identityDb.select().from(schema.projects).limit(1),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () => appDbService!.identityDb.select().from(schema.auditLogs).limit(1),
      (err) => getPgCode(err) === '42501',
    );

    // 6. Dedicated authDb (incidentiq_auth -> incidentiq_auth_reader) is non-superuser, NOBYPASSRLS,
    // reads credentials for login, and is denied writes and access to organizations/domain tables
    const authRoleInfo = await appDbService.authDb.execute(sql`
      SELECT current_user AS active_role, rolsuper, rolbypassrls
      FROM pg_roles
      WHERE rolname = current_user
    `);
    assert.equal((authRoleInfo[0] as Record<string, unknown>).active_role, 'incidentiq_auth');
    assert.equal((authRoleInfo[0] as Record<string, unknown>).rolsuper, false);
    assert.equal((authRoleInfo[0] as Record<string, unknown>).rolbypassrls, false);

    const [cred] = await appDbService.authDb
      .select({
        id: schema.users.id,
        email: schema.users.email,
        passwordHash: schema.users.passwordHash,
        fullName: schema.users.fullName,
        isEmailVerified: schema.users.isEmailVerified,
        avatarUrl: schema.users.avatarUrl,
        createdAt: schema.users.createdAt,
      })
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);
    assert.equal(cred.id, createdUser.id);
    assert.equal(cred.passwordHash, sentinelHash);

    await assert.rejects(
      () =>
        appDbService!.authDb.insert(schema.users).values({
          email: `forbidden-${suffix}@example.com`,
          passwordHash: sentinelHash,
          fullName: 'Forbidden Insert',
        }),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () => appDbService!.authDb.select().from(schema.organizations).limit(1),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () => appDbService!.authDb.select().from(schema.projects).limit(1),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () => appDbService!.authDb.select().from(schema.auditLogs).limit(1),
      (err) => getPgCode(err) === '42501',
    );
  });

  test('RLS enforces fail-closed SELECT/INSERT/UPDATE/DELETE, composite hierarchy FKs, uniques, append-only audit_logs, and max:1 pool isolation', async () => {
    assert.ok(appDbService);
    assert.ok(appSqlPool1);

    const suffix = randomUUID().slice(0, 8);

    const [orgA] = await appDbService.identityDb.execute<{
      id: string;
      name: string;
      slug: string;
      plan: string;
    }>(sql`
      INSERT INTO public.organizations (name, slug, plan)
      VALUES (${`Org A ${suffix}`}, ${`org-a-${suffix}`}, ${'FREE'})
      RETURNING id, name, slug, plan
    `);
    createdOrgIds.push(orgA.id);

    const [orgB] = await appDbService.identityDb.execute<{
      id: string;
      name: string;
      slug: string;
      plan: string;
    }>(sql`
      INSERT INTO public.organizations (name, slug, plan)
      VALUES (${`Org B ${suffix}`}, ${`org-b-${suffix}`}, ${'FREE'})
      RETURNING id, name, slug, plan
    `);
    createdOrgIds.push(orgB.id);

    // 1. Seed valid Org A & Org B hierarchies inside their respective tenant contexts
    const orgAData = await appDbService.withTenant(orgA.id, async (tx) => {
      const [projA1] = await tx
        .insert(schema.projects)
        .values({ organizationId: orgA.id, name: 'Project A1', slug: 'proj-a1' })
        .returning();
      const [projA2] = await tx
        .insert(schema.projects)
        .values({ organizationId: orgA.id, name: 'Project A2', slug: 'proj-a2' })
        .returning();
      const [envA1] = await tx
        .insert(schema.environments)
        .values({
          organizationId: orgA.id,
          projectId: projA1.id,
          name: 'Prod A1',
          slug: 'prod',
          type: 'PRODUCTION',
        })
        .returning();
      const [envA2] = await tx
        .insert(schema.environments)
        .values({
          organizationId: orgA.id,
          projectId: projA2.id,
          name: 'Prod A2',
          slug: 'prod',
          type: 'PRODUCTION',
        })
        .returning();
      const [svcA1] = await tx
        .insert(schema.services)
        .values({
          organizationId: orgA.id,
          projectId: projA1.id,
          environmentId: envA1.id,
          name: 'Service A1',
          slug: 'svc-a1',
        })
        .returning();
      const [incA1] = await tx
        .insert(schema.incidents)
        .values({
          organizationId: orgA.id,
          incidentNumber: 1,
          title: 'Incident A1',
          primaryServiceId: svcA1.id,
        })
        .returning();
      const [incA2] = await tx
        .insert(schema.incidents)
        .values({
          organizationId: orgA.id,
          incidentNumber: 2,
          title: 'Incident A2',
          primaryServiceId: svcA1.id,
        })
        .returning();
      const [rcaA2] = await tx
        .insert(schema.rcaRuns)
        .values({
          organizationId: orgA.id,
          incidentId: incA2.id,
          modelUsed: 'mock',
          promptVersion: 'v1',
        })
        .returning();
      const [nullableRcaAction] = await tx
        .insert(schema.remediationActions)
        .values({
          organizationId: orgA.id,
          incidentId: incA1.id,
          rcaRunId: null,
          title: 'Manual Restart Action',
          description: 'Validates nullable rca_run_id MATCH SIMPLE behavior',
          actionType: 'RESTART_POD',
        })
        .returning();

      return {
        projA1,
        projA2,
        envA1,
        envA2,
        svcA1,
        incA1,
        incA2,
        rcaA2,
        nullableRcaAction,
      };
    });
    assert.equal(orgAData.nullableRcaAction.rcaRunId, null);

    const orgBData = await appDbService.withTenant(orgB.id, async (tx) => {
      const [projB] = await tx
        .insert(schema.projects)
        .values({ organizationId: orgB.id, name: 'Project B', slug: 'proj-b' })
        .returning();
      const [envB] = await tx
        .insert(schema.environments)
        .values({
          organizationId: orgB.id,
          projectId: projB.id,
          name: 'Prod B',
          slug: 'prod',
          type: 'PRODUCTION',
        })
        .returning();
      const [svcB] = await tx
        .insert(schema.services)
        .values({
          organizationId: orgB.id,
          projectId: projB.id,
          environmentId: envB.id,
          name: 'Service B',
          slug: 'svc-b',
        })
        .returning();

      return { projB, envB, svcB };
    });

    // 2. Missing tenant context: SELECT returns 0 rows; INSERT throws 42501
    const noCtxRows = await appDbService.db.select().from(schema.projects);
    assert.equal(noCtxRows.length, 0);

    await assert.rejects(
      () =>
        appDbService!.db.insert(schema.projects).values({
          organizationId: orgA.id,
          name: 'Sneaky Project',
          slug: 'sneaky',
        }),
      (err) => getPgCode(err) === '42501',
    );

    // 3. Org B valid visibility, UPDATE/DELETE on invisible Org A rows (0 rows affected)
    await appDbService.withTenant(orgB.id, async (tx) => {
      const visibleProjects = await tx.select().from(schema.projects);
      assert.equal(visibleProjects.length, 1);
      assert.equal(visibleProjects[0].id, orgBData.projB.id);

      const updated = await tx
        .update(schema.projects)
        .set({ name: 'Hijacked' })
        .where(eq(schema.projects.id, orgAData.projA1.id))
        .returning();
      assert.equal(updated.length, 0);

      const deleted = await tx
        .delete(schema.projects)
        .where(eq(schema.projects.id, orgAData.projA1.id))
        .returning();
      assert.equal(deleted.length, 0);
    });

    // 4. Isolated failing cross-tenant writes inside Org B (one transaction per failure)
    await assert.rejects(
      () =>
        appDbService!.withTenant(orgB.id, (tx) =>
          tx.insert(schema.projects).values({
            organizationId: orgA.id,
            name: 'Cross-Tenant Write',
            slug: 'cross-write',
          }),
        ),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () =>
        appDbService!.withTenant(orgB.id, (tx) =>
          tx
            .update(schema.projects)
            .set({ organizationId: orgA.id })
            .where(eq(schema.projects.id, orgBData.projB.id)),
        ),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () =>
        appDbService!.withTenant(orgB.id, (tx) =>
          tx.insert(schema.environments).values({
            organizationId: orgB.id,
            projectId: orgAData.projA1.id,
            name: 'Cross Env',
            slug: 'cross-env',
            type: 'STAGING',
          }),
        ),
      (err) => getPgCode(err) === '23503',
    );

    await assert.rejects(
      () =>
        appDbService!.withTenant(orgB.id, (tx) =>
          tx.insert(schema.serviceDependencies).values({
            organizationId: orgB.id,
            upstreamServiceId: orgBData.svcB.id,
            downstreamServiceId: orgAData.svcA1.id,
          }),
        ),
      (err) => getPgCode(err) === '23503',
    );

    // 5. Isolated failing same-org composite hierarchy, check & unique constraint tests in Org A
    await assert.rejects(
      () =>
        appDbService!.withTenant(orgA.id, (tx) =>
          tx.insert(schema.services).values({
            organizationId: orgA.id,
            projectId: orgAData.projA1.id,
            environmentId: orgAData.envA2.id,
            name: 'Mismatched Env Service',
            slug: 'mismatch-env-svc',
          }),
        ),
      (err) => getPgCode(err) === '23503',
    );

    await assert.rejects(
      () =>
        appDbService!.withTenant(orgA.id, (tx) =>
          tx.insert(schema.remediationActions).values({
            organizationId: orgA.id,
            incidentId: orgAData.incA1.id,
            rcaRunId: orgAData.rcaA2.id,
            title: 'Mismatched RCA Action',
            description: 'Should fail composite FK',
            actionType: 'ROLLBACK_DEPLOYMENT',
          }),
        ),
      (err) => getPgCode(err) === '23503',
    );

    await assert.rejects(
      () =>
        appDbService!.withTenant(orgA.id, (tx) =>
          tx.insert(schema.serviceDependencies).values({
            organizationId: orgA.id,
            upstreamServiceId: orgAData.svcA1.id,
            downstreamServiceId: orgAData.svcA1.id,
          }),
        ),
      (err) => getPgCode(err) === '23514',
    );

    await assert.rejects(
      () =>
        appDbService!.withTenant(orgA.id, (tx) =>
          tx.insert(schema.projects).values({
            organizationId: orgA.id,
            name: 'Duplicate Slug Project',
            slug: 'proj-a1',
          }),
        ),
      (err) => getPgCode(err) === '23505',
    );

    await assert.rejects(
      () =>
        appDbService!.withTenant(orgA.id, (tx) =>
          tx.insert(schema.incidents).values({
            organizationId: orgA.id,
            incidentNumber: 1,
            title: 'Duplicate Number Incident',
          }),
        ),
      (err) => getPgCode(err) === '23505',
    );

    // 6. Append-only audit_logs: INSERT succeeds; isolated UPDATE and DELETE fail with 42501
    const [auditRow] = await appDbService.withTenant(orgA.id, (tx) =>
      tx
        .insert(schema.auditLogs)
        .values({
          organizationId: orgA.id,
          action: 'TEST_EVENT',
          resourceType: 'project',
          resourceId: orgAData.projA1.id,
        })
        .returning(),
    );
    assert.ok(auditRow.id);

    await assert.rejects(
      () =>
        appDbService!.withTenant(orgA.id, (tx) =>
          tx
            .update(schema.auditLogs)
            .set({ action: 'TAMPERED' })
            .where(eq(schema.auditLogs.id, auditRow.id)),
        ),
      (err) => getPgCode(err) === '42501',
    );

    await assert.rejects(
      () =>
        appDbService!.withTenant(orgA.id, (tx) =>
          tx
            .delete(schema.auditLogs)
            .where(eq(schema.auditLogs.id, auditRow.id)),
        ),
      (err) => getPgCode(err) === '42501',
    );

    // 7. Pooled connection reuse (max: 1): verify zero context leakage across transactions
    const pool1Db = drizzle(appSqlPool1, { schema });

    const txARows = await pool1Db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.current_organization_id', ${orgA.id}, true)`,
      );
      return tx.select().from(schema.projects);
    });
    assert.equal(txARows.length, 2);
    assert.ok(txARows.every((p) => p.organizationId === orgA.id));

    const txBRows = await pool1Db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.current_organization_id', ${orgB.id}, true)`,
      );
      return tx.select().from(schema.projects);
    });
    assert.equal(txBRows.length, 1);
    assert.equal(txBRows[0].organizationId, orgB.id);

    // Same max:1 pooled connection outside any transaction must see 0 rows
    const postPoolRows = await pool1Db.select().from(schema.projects);
    assert.equal(postPoolRows.length, 0);

    // 8. Invalid tenant context fails safely at both application and PostgreSQL layers
    await assert.rejects(
      () => appDbService!.withTenant('not-a-uuid', async () => 'unreachable'),
      BadRequestException,
    );
    await assert.rejects(
      () => appDbService!.withTenant('', async () => 'unreachable'),
      BadRequestException,
    );

    const invalidSqlRows = await pool1Db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.current_organization_id', 'not-a-uuid', true)`,
      );
      const helperRes = await tx.execute(
        sql`SELECT public.app_current_organization_id() AS org_id`,
      );
      assert.equal((helperRes[0] as Record<string, unknown>).org_id, null);
      return tx.select().from(schema.projects);
    });
    assert.equal(invalidSqlRows.length, 0);
  });
}
