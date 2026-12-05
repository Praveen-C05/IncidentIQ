import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after, before } from 'node:test';
import { ConfigModule } from '@nestjs/config';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { UserRole } from '@incidentiq/shared';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import postgres from 'postgres';
import { validateEnvironment } from '../../common/config/env.validation';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { DatabaseModule } from '../../database/database.module';
import { DatabaseService } from '../../database/database.service';
import * as schema from '../../database/schema';
import { AuthModule } from '../auth/auth.module';
import { AuthService } from '../auth/auth.service';
import { ServicesModule } from './services.module';
import { ServicesService } from './services.service';

const RUN_LIVE = process.env.RUN_LIVE_DB_TESTS === 'true';
const DATABASE_URL = process.env.DATABASE_URL;
const AUTH_DATABASE_URL = process.env.AUTH_DATABASE_URL;
const IDENTITY_DATABASE_URL = process.env.IDENTITY_DATABASE_URL;
const DATABASE_MIGRATION_URL = process.env.DATABASE_MIGRATION_URL;

const EXPECTED_LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const EXPECTED_DB_NAME = 'incidentiq_db';
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getPgCode(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') {
    return undefined;
  }
  const e = err as { code?: unknown; cause?: { code?: unknown } };
  const code = e.code ?? e.cause?.code;
  return typeof code === 'string' ? code : undefined;
}

function assertLocalUrl(rawUrl: string, label: string): { host: string; dbName: string } {
  const parsed = new URL(rawUrl);
  const host = parsed.hostname.toLowerCase();
  if (!EXPECTED_LOCAL_HOSTS.has(host)) {
    throw new Error(
      `Preflight refused ${label}: host must be localhost or 127.0.0.1`,
    );
  }
  const dbName = parsed.pathname.replace(/^\/+/, '');
  if (dbName !== EXPECTED_DB_NAME) {
    throw new Error(
      `Preflight refused ${label}: expected database ${EXPECTED_DB_NAME}, got ${dbName}`,
    );
  }
  return { host, dbName };
}

if (
  !RUN_LIVE ||
  !DATABASE_URL ||
  !AUTH_DATABASE_URL ||
  !IDENTITY_DATABASE_URL ||
  !DATABASE_MIGRATION_URL
) {
  test(
    'Phase 2A live PostgreSQL integration suite is opt-in (set RUN_LIVE_DB_TESTS=true)',
    {
      skip: 'RUN_LIVE_DB_TESTS=true or required database env vars not set; skipping live PostgreSQL tests.',
    },
    () => undefined,
  );
} else {
  const runId = randomUUID().slice(0, 8);
  const runPrefix = `live2a-${runId}`;

  const manifest = {
    runId,
    runPrefix,
    organizationIds: [] as string[],
    userIds: [] as string[],
    membershipPairs: [] as Array<{ organizationId: string; userId: string }>,
    projectIds: [] as string[],
    environmentIds: [] as string[],
    serviceIds: [] as string[],
    dependencyIds: [] as string[],
    auditLogIds: [] as string[],
  };

  let preflightPassed = false;
  let migrationSql: postgres.Sql | undefined;
  let app: NestFastifyApplication | undefined;
  let databaseService: DatabaseService | undefined;
  let authService: AuthService | undefined;
  let servicesService: ServicesService | undefined;

  let orgAId = '';
  let orgBId = '';
  let orgAOwnerToken = '';
  let orgAOwnerUserId = '';
  let orgAServiceOwnerToken = '';
  let orgAViewerToken = '';
  let orgBOwnerToken = '';

  let orgAProjectId = '';
  let orgAEnvProdId = '';
  let orgAEnvStageId = '';
  let orgASvc1Id = '';
  let orgASvc2Id = '';
  let orgASvc1DepId = '';
  let orgBProjectId = '';
  let orgBEnvId = '';
  let orgBSvcId = '';

  const report = {
    preflight: {} as Record<string, unknown>,
    cleanup: { executed: false } as Record<string, unknown>,
  };

  async function runPreflight(): Promise<void> {
    assertLocalUrl(DATABASE_URL!, 'DATABASE_URL');
    assertLocalUrl(AUTH_DATABASE_URL!, 'AUTH_DATABASE_URL');
    assertLocalUrl(IDENTITY_DATABASE_URL!, 'IDENTITY_DATABASE_URL');
    assertLocalUrl(DATABASE_MIGRATION_URL!, 'DATABASE_MIGRATION_URL');

    const appProbe = postgres(DATABASE_URL!, { max: 1, connect_timeout: 5 });
    const authProbe = postgres(AUTH_DATABASE_URL!, { max: 1, connect_timeout: 5 });
    const identityProbe = postgres(IDENTITY_DATABASE_URL!, { max: 1, connect_timeout: 5 });
    const migProbe = postgres(DATABASE_MIGRATION_URL!, { max: 1, connect_timeout: 5 });

    try {
      const [[appId], [authId], [identId], [migId]] = await Promise.all([
        appProbe`SELECT current_database() AS db, current_user AS usr`,
        authProbe`SELECT current_database() AS db, current_user AS usr`,
        identityProbe`SELECT current_database() AS db, current_user AS usr`,
        migProbe`SELECT current_database() AS db, current_user AS usr`,
      ]);

      assert.equal(appId.db, EXPECTED_DB_NAME);
      assert.equal(authId.db, EXPECTED_DB_NAME);
      assert.equal(identId.db, EXPECTED_DB_NAME);
      assert.equal(migId.db, EXPECTED_DB_NAME);

      assert.equal(appId.usr, 'incidentiq_app');
      assert.equal(authId.usr, 'incidentiq_auth');
      assert.equal(identId.usr, 'incidentiq_identity');
      assert.equal(migId.usr, 'incidentiq_user');

      const [roleRow] = await appProbe`
        SELECT
          rolsuper,
          rolcreaterole,
          rolcreatedb,
          rolinherit,
          rolbypassrls
        FROM pg_roles
        WHERE rolname = 'incidentiq_app'
      `;
      assert.equal(roleRow.rolsuper, false);
      assert.equal(roleRow.rolcreaterole, false);
      assert.equal(roleRow.rolcreatedb, false);
      assert.equal(roleRow.rolinherit, false);
      assert.equal(roleRow.rolbypassrls, false);

      const rlsTables = [
        'projects',
        'environments',
        'services',
        'service_dependencies',
        'audit_logs',
      ];
      const rlsRows = await migProbe<{
        relname: string;
        relrowsecurity: boolean;
        relforcerowsecurity: boolean;
      }[]>`
        SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = ANY(${migProbe.array(rlsTables)}::text[])
      `;
      assert.equal(rlsRows.length, rlsTables.length);
      for (const r of rlsRows) {
        assert.equal(r.relrowsecurity, true, `RLS must be enabled on ${r.relname}`);
        assert.equal(r.relforcerowsecurity, true, `FORCE RLS must be enabled on ${r.relname}`);
      }

      const [privRow] = await migProbe<Record<string, boolean>[]>`
        SELECT
          has_table_privilege('incidentiq_app', 'public.projects', 'SELECT, INSERT, UPDATE, DELETE') AS projects_crud,
          has_table_privilege('incidentiq_app', 'public.environments', 'SELECT, INSERT, UPDATE, DELETE') AS envs_crud,
          has_table_privilege('incidentiq_app', 'public.services', 'SELECT, INSERT, UPDATE, DELETE') AS services_crud,
          has_table_privilege('incidentiq_app', 'public.service_dependencies', 'SELECT, INSERT, UPDATE, DELETE') AS deps_crud,
          has_table_privilege('incidentiq_app', 'public.audit_logs', 'SELECT, INSERT') AS audit_append,
          has_table_privilege('incidentiq_app', 'public.audit_logs', 'UPDATE') AS audit_update,
          has_table_privilege('incidentiq_app', 'public.audit_logs', 'DELETE') AS audit_delete,
          has_table_privilege('incidentiq_app', 'public.users', 'SELECT, INSERT, UPDATE, DELETE') AS app_users_priv,
          has_table_privilege('incidentiq_app', 'public.organizations', 'SELECT, INSERT, UPDATE, DELETE') AS app_orgs_priv,
          has_table_privilege('incidentiq_app', 'public.organization_members', 'SELECT, INSERT, UPDATE, DELETE') AS app_members_priv
      `;
      assert.equal(privRow.projects_crud, true);
      assert.equal(privRow.envs_crud, true);
      assert.equal(privRow.services_crud, true);
      assert.equal(privRow.deps_crud, true);
      assert.equal(privRow.audit_append, true);
      assert.equal(privRow.audit_update, false);
      assert.equal(privRow.audit_delete, false);
      assert.equal(privRow.app_users_priv, false);
      assert.equal(privRow.app_orgs_priv, false);
      assert.equal(privRow.app_members_priv, false);

      // Verify FK graph supports child-to-parent cleanup order safely:
      // audit_logs -> service_dependencies -> services -> environments -> projects -> organization_members -> organizations -> users
      const fkRows = await migProbe<{
        child_table: string;
        parent_table: string;
        delete_rule: string;
      }[]>`
        SELECT
          tc.table_name AS child_table,
          ccu.table_name AS parent_table,
          rc.delete_rule
        FROM information_schema.table_constraints tc
        JOIN information_schema.referential_constraints rc
          ON rc.constraint_schema = tc.constraint_schema
         AND rc.constraint_name = tc.constraint_name
        JOIN information_schema.constraint_column_usage ccu
          ON ccu.constraint_schema = rc.unique_constraint_schema
         AND ccu.constraint_name = rc.unique_constraint_name
        WHERE tc.constraint_schema = 'public'
          AND tc.constraint_type = 'FOREIGN KEY'
          AND ccu.table_name = ANY(ARRAY[
            'audit_logs', 'service_dependencies', 'services', 'environments',
            'projects', 'organization_members', 'organizations', 'users'
          ]::text[])
      `;
      const cleanupOrder = [
        'audit_logs',
        'service_dependencies',
        'services',
        'environments',
        'projects',
        'organization_members',
        'organizations',
        'users',
      ];
      const rank = new Map(cleanupOrder.map((t, idx) => [t, idx]));
      for (const fk of fkRows) {
        const parentRank = rank.get(fk.parent_table);
        const childRank = rank.get(fk.child_table);
        if (parentRank !== undefined && childRank !== undefined) {
          assert.ok(
            childRank < parentRank,
            `Cleanup order check failed: ${fk.child_table} -> ${fk.parent_table}`,
          );
        }
      }

      report.preflight = {
        database: EXPECTED_DB_NAME,
        hostsVerifiedLocal: true,
        roles: {
          app: appId.usr,
          auth: authId.usr,
          identity: identId.usr,
          migration: migId.usr,
        },
        incidentiqAppNonSuperuserNoBypassRls: true,
        rlsEnabledAndForcedOn5Tables: true,
        grantsVerified: true,
        fkDeletionOrderVerified: true,
        fkConstraintsInspected: fkRows.length,
      };
      console.log('[PREFLIGHT_PASS]', JSON.stringify(report.preflight));
      preflightPassed = true;
    } finally {
      await Promise.allSettled([
        appProbe.end(),
        authProbe.end(),
        identityProbe.end(),
        migProbe.end(),
      ]);
    }
  }

  async function recordAuditLogForResource(
    orgId: string,
    action: string,
    resourceId: string,
  ): Promise<string> {
    assert.ok(databaseService);
    const [row] = await databaseService.withTenant(orgId, (tx) =>
      tx
        .select({ id: schema.auditLogs.id })
        .from(schema.auditLogs)
        .where(
          and(
            eq(schema.auditLogs.organizationId, orgId),
            eq(schema.auditLogs.action, action),
            eq(schema.auditLogs.resourceId, resourceId),
          ),
        )
        .orderBy(desc(schema.auditLogs.createdAt))
        .limit(1),
    );
    assert.ok(row?.id, `Missing audit_logs record for ${action} (${resourceId})`);
    manifest.auditLogIds.push(row.id);
    return row.id;
  }

  async function insertIsolatedMember(
    orgId: string,
    email: string,
    fullName: string,
    password: string,
    role: UserRole,
  ): Promise<{ userId: string; accessToken: string }> {
    assert.ok(authService && databaseService);
    const passwordHash = await authService.hashPassword(password);
    const [userRow] = await databaseService.identityDb.execute<{ id: string }>(sql`
      INSERT INTO public.users (email, password_hash, full_name)
      VALUES (${email}, ${passwordHash}, ${fullName})
      RETURNING id
    `);
    assert.ok(userRow?.id);
    manifest.userIds.push(userRow.id);

    await databaseService.identityDb.execute(sql`
      INSERT INTO public.organization_members (organization_id, user_id, role)
      VALUES (${orgId}, ${userRow.id}, ${role})
    `);
    manifest.membershipPairs.push({ organizationId: orgId, userId: userRow.id });

    const loginRes = await authService.login({
      email,
      password,
      organizationId: orgId,
    });
    assert.equal('accessToken' in loginRes, true);
    if (!('accessToken' in loginRes)) {
      throw new Error('Expected accessToken on test member login');
    }
    return { userId: userRow.id, accessToken: loginRes.accessToken };
  }

  before(async () => {
    // Stage 1: Read-only preflight before any Nest module or fixture writes.
    await runPreflight();

    // Stage 2: Initialize app modules (Postgres only, no Redis dependency) & create isolated fixtures.
    migrationSql = postgres(DATABASE_MIGRATION_URL!, { max: 2 });

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: ['.env', '../../.env'],
          validate: validateEnvironment,
        }),
        DatabaseModule,
        AuthModule,
        ServicesModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    app.useGlobalPipes(new ZodValidationPipe());
    app.setGlobalPrefix('api/v1');
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    databaseService = moduleRef.get(DatabaseService);
    authService = moduleRef.get(AuthService);
    servicesService = moduleRef.get(ServicesService);
    assert.ok(databaseService);
    assert.ok(authService);
    assert.ok(servicesService);

    const testPass = `LiveRls!${runId}Pass1`;

    // Org A Owner via real AuthService.register()
    const regA = await authService.register({
      email: `${runPrefix}-owner-a@example.com`,
      password: testPass,
      fullName: `Org A Owner ${runId}`,
      organizationName: `Live Org A ${runId}`,
    });
    orgAId = regA.organization.id;
    orgAOwnerUserId = regA.user.id;
    orgAOwnerToken = regA.accessToken;
    manifest.organizationIds.push(orgAId);
    manifest.userIds.push(orgAOwnerUserId);
    manifest.membershipPairs.push({
      organizationId: orgAId,
      userId: orgAOwnerUserId,
    });

    // Org B Owner via real AuthService.register()
    const regB = await authService.register({
      email: `${runPrefix}-owner-b@example.com`,
      password: testPass,
      fullName: `Org B Owner ${runId}`,
      organizationName: `Live Org B ${runId}`,
    });
    orgBId = regB.organization.id;
    orgBOwnerToken = regB.accessToken;
    manifest.organizationIds.push(orgBId);
    manifest.userIds.push(regB.user.id);
    manifest.membershipPairs.push({
      organizationId: orgBId,
      userId: regB.user.id,
    });

    // Org A SERVICE_OWNER & VIEWER
    const svcOwnerA = await insertIsolatedMember(
      orgAId,
      `${runPrefix}-svc-owner-a@example.com`,
      `Org A Service Owner ${runId}`,
      testPass,
      'SERVICE_OWNER',
    );
    orgAServiceOwnerToken = svcOwnerA.accessToken;

    const viewerA = await insertIsolatedMember(
      orgAId,
      `${runPrefix}-viewer-a@example.com`,
      `Org A Viewer ${runId}`,
      testPass,
      'VIEWER',
    );
    orgAViewerToken = viewerA.accessToken;
  });

  after(async () => {
    const cleanupErrors: string[] = [];

    try {
      if (
        preflightPassed &&
        migrationSql &&
        (manifest.organizationIds.length > 0 || manifest.userIds.length > 0)
      ) {
        // Validate every manifest ID format before any DELETE
        const allUuids = [
          ...manifest.organizationIds,
          ...manifest.userIds,
          ...manifest.projectIds,
          ...manifest.environmentIds,
          ...manifest.serviceIds,
          ...manifest.dependencyIds,
          ...manifest.auditLogIds,
        ];
        for (const id of allUuids) {
          if (!UUID_REGEX.test(id)) {
            throw new Error(`Fail-closed cleanup aborted: non-UUID ID ${id}`);
          }
        }

        const deletedCounts = await migrationSql.begin(async (tx) => {
          // Verify organization & user ownership strictly matches this test run
          if (manifest.organizationIds.length > 0) {
            const orgRows = await tx<{ id: string; name: string }[]>`
              SELECT id, name FROM public.organizations
              WHERE id = ANY(${tx.array(manifest.organizationIds)}::uuid[])
            `;
            for (const o of orgRows) {
              if (!o.name.includes(runId)) {
                throw new Error(
                  `Fail-closed cleanup aborted: organization ${o.id} does not belong to run ${runId}`,
                );
              }
            }
          }

          if (manifest.userIds.length > 0) {
            const userRows = await tx<{ id: string; email: string }[]>`
              SELECT id, email FROM public.users
              WHERE id = ANY(${tx.array(manifest.userIds)}::uuid[])
            `;
            for (const u of userRows) {
              if (!u.email.startsWith(`${runPrefix}-`)) {
                throw new Error(
                  `Fail-closed cleanup aborted: user ${u.id} does not belong to run ${runId}`,
                );
              }
            }
          }

          // Fail closed if any domain/audit row recorded in manifest isn't owned by manifest.organizationIds
          const orgSet = new Set(manifest.organizationIds);
          const verifyOwned = async (tableName: string, ids: string[]) => {
            if (ids.length === 0) return;
            const rows = await tx.unsafe<{ id: string; organization_id: string }[]>(
              `SELECT id, organization_id FROM public.${tableName} WHERE id = ANY($1::uuid[])`,
              [ids],
            );
            for (const r of rows) {
              if (!orgSet.has(r.organization_id)) {
                throw new Error(
                  `Fail-closed cleanup aborted: ${tableName}.${r.id} belongs to unexpected org ${r.organization_id}`,
                );
              }
            }
          };

          await verifyOwned('audit_logs', manifest.auditLogIds);
          await verifyOwned('service_dependencies', manifest.dependencyIds);
          await verifyOwned('services', manifest.serviceIds);
          await verifyOwned('environments', manifest.environmentIds);
          await verifyOwned('projects', manifest.projectIds);

          // Explicit child-to-parent ID deletes (no TRUNCATE, no broad deletes, no unverified cascade)
          const delAudit =
            manifest.auditLogIds.length > 0
              ? await tx`
                  DELETE FROM public.audit_logs
                  WHERE id = ANY(${tx.array(manifest.auditLogIds)}::uuid[])
                    AND organization_id = ANY(${tx.array(manifest.organizationIds)}::uuid[])
                  RETURNING id
                `
              : [];

          const delDeps =
            manifest.dependencyIds.length > 0
              ? await tx`
                  DELETE FROM public.service_dependencies
                  WHERE id = ANY(${tx.array(manifest.dependencyIds)}::uuid[])
                    AND organization_id = ANY(${tx.array(manifest.organizationIds)}::uuid[])
                  RETURNING id
                `
              : [];

          const delSvcs =
            manifest.serviceIds.length > 0
              ? await tx`
                  DELETE FROM public.services
                  WHERE id = ANY(${tx.array(manifest.serviceIds)}::uuid[])
                    AND organization_id = ANY(${tx.array(manifest.organizationIds)}::uuid[])
                  RETURNING id
                `
              : [];

          const delEnvs =
            manifest.environmentIds.length > 0
              ? await tx`
                  DELETE FROM public.environments
                  WHERE id = ANY(${tx.array(manifest.environmentIds)}::uuid[])
                    AND organization_id = ANY(${tx.array(manifest.organizationIds)}::uuid[])
                  RETURNING id
                `
              : [];

          const delProjs =
            manifest.projectIds.length > 0
              ? await tx`
                  DELETE FROM public.projects
                  WHERE id = ANY(${tx.array(manifest.projectIds)}::uuid[])
                    AND organization_id = ANY(${tx.array(manifest.organizationIds)}::uuid[])
                  RETURNING id
                `
              : [];

          const delMembers =
            manifest.organizationIds.length > 0 && manifest.userIds.length > 0
              ? await tx`
                  DELETE FROM public.organization_members
                  WHERE organization_id = ANY(${tx.array(manifest.organizationIds)}::uuid[])
                    AND user_id = ANY(${tx.array(manifest.userIds)}::uuid[])
                  RETURNING organization_id
                `
              : [];

          const delOrgs =
            manifest.organizationIds.length > 0
              ? await tx`
                  DELETE FROM public.organizations
                  WHERE id = ANY(${tx.array(manifest.organizationIds)}::uuid[])
                  RETURNING id
                `
              : [];

          const delUsers =
            manifest.userIds.length > 0
              ? await tx`
                  DELETE FROM public.users
                  WHERE id = ANY(${tx.array(manifest.userIds)}::uuid[])
                  RETURNING id
                `
              : [];

          return {
            auditLogsDeleted: delAudit.length,
            dependenciesDeleted: delDeps.length,
            servicesDeleted: delSvcs.length,
            environmentsDeleted: delEnvs.length,
            projectsDeleted: delProjs.length,
            membershipsDeleted: delMembers.length,
            organizationsDeleted: delOrgs.length,
            usersDeleted: delUsers.length,
          };
        });

        // Post-cleanup count verification across all manifest targets
        const [remaining] = await migrationSql<Record<string, number>[]>`
          SELECT
            (SELECT COUNT(*)::int FROM public.audit_logs WHERE organization_id = ANY(${migrationSql.array(manifest.organizationIds)}::uuid[])) AS audit_logs,
            (SELECT COUNT(*)::int FROM public.service_dependencies WHERE organization_id = ANY(${migrationSql.array(manifest.organizationIds)}::uuid[])) AS service_dependencies,
            (SELECT COUNT(*)::int FROM public.services WHERE organization_id = ANY(${migrationSql.array(manifest.organizationIds)}::uuid[])) AS services,
            (SELECT COUNT(*)::int FROM public.environments WHERE organization_id = ANY(${migrationSql.array(manifest.organizationIds)}::uuid[])) AS environments,
            (SELECT COUNT(*)::int FROM public.projects WHERE organization_id = ANY(${migrationSql.array(manifest.organizationIds)}::uuid[])) AS projects,
            (SELECT COUNT(*)::int FROM public.organization_members WHERE organization_id = ANY(${migrationSql.array(manifest.organizationIds)}::uuid[])) AS organization_members,
            (SELECT COUNT(*)::int FROM public.organizations WHERE id = ANY(${migrationSql.array(manifest.organizationIds)}::uuid[])) AS organizations,
            (SELECT COUNT(*)::int FROM public.users WHERE id = ANY(${migrationSql.array(manifest.userIds)}::uuid[])) AS users
        `;

        report.cleanup = {
          executed: true,
          deletedCounts,
          remainingCounts: remaining,
        };
        console.log('[CLEANUP_VERIFIED]', JSON.stringify(report.cleanup));

        for (const [tbl, count] of Object.entries(remaining)) {
          if (count !== 0) {
            cleanupErrors.push(`Remaining fixtures in ${tbl}: ${count}`);
          }
        }
      }
    } catch (err) {
      cleanupErrors.push(err instanceof Error ? err.message : String(err));
      console.error('[CLEANUP_ERROR]', cleanupErrors.join('; '));
    } finally {
      await Promise.allSettled([
        app ? app.close() : Promise.resolve(),
        migrationSql ? migrationSql.end() : Promise.resolve(),
      ]);
    }

    if (cleanupErrors.length > 0) {
      throw new Error(
        `Fixture cleanup errors (${cleanupErrors.join('; ')}); manifest orgIds=${manifest.organizationIds.join(',')}, userIds=${manifest.userIds.join(',')}`,
      );
    }
  });

  test('Scenario 1: incidentiq_app creates projects, environments, services, and dependencies with atomic audit logs', async () => {
    assert.ok(app && databaseService);

    // 1. Create Org A Project
    const projRes = await app.inject({
      method: 'POST',
      url: '/api/v1/services/projects',
      headers: { authorization: `Bearer ${orgAOwnerToken}` },
      payload: {
        name: `Core ${runId}`,
        slug: `${runPrefix}-core`,
        description: 'Live RLS verification project',
      },
    });
    assert.equal(projRes.statusCode, 201);
    const proj = projRes.json();
    orgAProjectId = proj.id;
    manifest.projectIds.push(orgAProjectId);
    await recordAuditLogForResource(orgAId, 'PROJECT_CREATED', orgAProjectId);

    // 2. Create Production & Staging environments in Org A project
    const envProdRes = await app.inject({
      method: 'POST',
      url: `/api/v1/services/projects/${orgAProjectId}/environments`,
      headers: { authorization: `Bearer ${orgAOwnerToken}` },
      payload: { name: 'Production', slug: 'production', type: 'PRODUCTION' },
    });
    assert.equal(envProdRes.statusCode, 201);
    orgAEnvProdId = envProdRes.json().id;
    manifest.environmentIds.push(orgAEnvProdId);
    await recordAuditLogForResource(orgAId, 'ENVIRONMENT_CREATED', orgAEnvProdId);

    const envStageRes = await app.inject({
      method: 'POST',
      url: `/api/v1/services/projects/${orgAProjectId}/environments`,
      headers: { authorization: `Bearer ${orgAOwnerToken}` },
      payload: { name: 'Staging', slug: 'staging', type: 'STAGING' },
    });
    assert.equal(envStageRes.statusCode, 201);
    orgAEnvStageId = envStageRes.json().id;
    manifest.environmentIds.push(orgAEnvStageId);
    await recordAuditLogForResource(orgAId, 'ENVIRONMENT_CREATED', orgAEnvStageId);

    // 3. Create 2 services as SERVICE_OWNER
    const svc1Res = await app.inject({
      method: 'POST',
      url: '/api/v1/services',
      headers: { authorization: `Bearer ${orgAServiceOwnerToken}` },
      payload: {
        projectId: orgAProjectId,
        environmentId: orgAEnvProdId,
        name: 'Gateway API',
        slug: `${runPrefix}-gateway`,
        tier: 1,
        repositoryUrl: 'HTTPS://github.com/incidentiq/gateway',
      },
    });
    assert.equal(svc1Res.statusCode, 201);
    orgASvc1Id = svc1Res.json().id;
    manifest.serviceIds.push(orgASvc1Id);
    await recordAuditLogForResource(orgAId, 'SERVICE_CREATED', orgASvc1Id);

    const svc2Res = await app.inject({
      method: 'POST',
      url: '/api/v1/services',
      headers: { authorization: `Bearer ${orgAServiceOwnerToken}` },
      payload: {
        projectId: orgAProjectId,
        environmentId: orgAEnvStageId,
        name: 'Orders API',
        slug: `${runPrefix}-orders`,
        tier: 2,
      },
    });
    assert.equal(svc2Res.statusCode, 201);
    orgASvc2Id = svc2Res.json().id;
    manifest.serviceIds.push(orgASvc2Id);
    await recordAuditLogForResource(orgAId, 'SERVICE_CREATED', orgASvc2Id);

    // 4. Create dependency between Org A services
    const depRes = await app.inject({
      method: 'POST',
      url: '/api/v1/services/dependencies',
      headers: { authorization: `Bearer ${orgAServiceOwnerToken}` },
      payload: {
        upstreamServiceId: orgASvc1Id,
        downstreamServiceId: orgASvc2Id,
        dependencyType: 'GRPC',
        isCritical: true,
      },
    });
    assert.equal(depRes.statusCode, 201);
    orgASvc1DepId = depRes.json().id;
    manifest.dependencyIds.push(orgASvc1DepId);
    await recordAuditLogForResource(orgAId, 'SERVICE_DEPENDENCY_CREATED', orgASvc1DepId);

    // 5. Read back persisted PostgreSQL data via GET endpoints (as VIEWER)
    const getServices = await app.inject({
      method: 'GET',
      url: '/api/v1/services',
      headers: { authorization: `Bearer ${orgAViewerToken}` },
    });
    assert.equal(getServices.statusCode, 200);
    assert.equal(getServices.json().length, 2);

    const getEnvFiltered = await app.inject({
      method: 'GET',
      url: `/api/v1/services?environmentId=${orgAEnvProdId}`,
      headers: { authorization: `Bearer ${orgAViewerToken}` },
    });
    assert.equal(getEnvFiltered.statusCode, 200);
    assert.equal(getEnvFiltered.json().length, 1);
    assert.deepEqual(getEnvFiltered.json()[0].downstreamDependencies, []);

    const getTopo = await app.inject({
      method: 'GET',
      url: '/api/v1/services/topology',
      headers: { authorization: `Bearer ${orgAViewerToken}` },
    });
    assert.equal(getTopo.statusCode, 200);
    assert.equal(getTopo.json().nodes.length, 2);
    assert.equal(getTopo.json().edges.length, 1);
    assert.equal(getTopo.json().edges[0].id, orgASvc1DepId);
  });

  test('Scenario 2: RBAC enforces 403 for VIEWER on all writes and SERVICE_OWNER on projects/environments', async () => {
    assert.ok(app);

    const viewerProject = await app.inject({
      method: 'POST',
      url: '/api/v1/services/projects',
      headers: { authorization: `Bearer ${orgAViewerToken}` },
      payload: { name: 'Denied', slug: `${runPrefix}-denied-p` },
    });
    assert.equal(viewerProject.statusCode, 403);

    const viewerEnv = await app.inject({
      method: 'POST',
      url: `/api/v1/services/projects/${orgAProjectId}/environments`,
      headers: { authorization: `Bearer ${orgAViewerToken}` },
      payload: { name: 'Denied', slug: 'denied-e', type: 'STAGING' },
    });
    assert.equal(viewerEnv.statusCode, 403);

    const viewerSvc = await app.inject({
      method: 'POST',
      url: '/api/v1/services',
      headers: { authorization: `Bearer ${orgAViewerToken}` },
      payload: {
        projectId: orgAProjectId,
        environmentId: orgAEnvProdId,
        name: 'Denied Svc',
        slug: `${runPrefix}-denied-s`,
      },
    });
    assert.equal(viewerSvc.statusCode, 403);

    const viewerDep = await app.inject({
      method: 'POST',
      url: '/api/v1/services/dependencies',
      headers: { authorization: `Bearer ${orgAViewerToken}` },
      payload: { upstreamServiceId: orgASvc2Id, downstreamServiceId: orgASvc1Id },
    });
    assert.equal(viewerDep.statusCode, 403);

    const svcOwnerProj = await app.inject({
      method: 'POST',
      url: '/api/v1/services/projects',
      headers: { authorization: `Bearer ${orgAServiceOwnerToken}` },
      payload: { name: 'Denied SO', slug: `${runPrefix}-denied-so-p` },
    });
    assert.equal(svcOwnerProj.statusCode, 403);

    const svcOwnerEnv = await app.inject({
      method: 'POST',
      url: `/api/v1/services/projects/${orgAProjectId}/environments`,
      headers: { authorization: `Bearer ${orgAServiceOwnerToken}` },
      payload: { name: 'Denied SO Env', slug: 'denied-so-e', type: 'STAGING' },
    });
    assert.equal(svcOwnerEnv.statusCode, 403);
  });

  test('Scenario 3: PostgreSQL RLS and composite FKs isolate Org A and Org B reads and writes (404 / 42501 / 23503)', async () => {
    assert.ok(app && databaseService);

    // Seed Org B baseline project, env, service
    const projBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/services/projects',
      headers: { authorization: `Bearer ${orgBOwnerToken}` },
      payload: { name: `Org B Core ${runId}`, slug: `${runPrefix}-b-core` },
    });
    assert.equal(projBRes.statusCode, 201);
    orgBProjectId = projBRes.json().id;
    manifest.projectIds.push(orgBProjectId);
    await recordAuditLogForResource(orgBId, 'PROJECT_CREATED', orgBProjectId);

    const envBRes = await app.inject({
      method: 'POST',
      url: `/api/v1/services/projects/${orgBProjectId}/environments`,
      headers: { authorization: `Bearer ${orgBOwnerToken}` },
      payload: { name: 'Prod', slug: 'production', type: 'PRODUCTION' },
    });
    assert.equal(envBRes.statusCode, 201);
    orgBEnvId = envBRes.json().id;
    manifest.environmentIds.push(orgBEnvId);
    await recordAuditLogForResource(orgBId, 'ENVIRONMENT_CREATED', orgBEnvId);

    const svcBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/services',
      headers: { authorization: `Bearer ${orgBOwnerToken}` },
      payload: {
        projectId: orgBProjectId,
        environmentId: orgBEnvId,
        name: 'Org B Ledger',
        slug: `${runPrefix}-b-ledger`,
      },
    });
    assert.equal(svcBRes.statusCode, 201);
    orgBSvcId = svcBRes.json().id;
    manifest.serviceIds.push(orgBSvcId);
    await recordAuditLogForResource(orgBId, 'SERVICE_CREATED', orgBSvcId);

    // Org B cannot read Org A service or project environments -> 404
    const crossReadSvc = await app.inject({
      method: 'GET',
      url: `/api/v1/services/${orgASvc1Id}`,
      headers: { authorization: `Bearer ${orgBOwnerToken}` },
    });
    assert.equal(crossReadSvc.statusCode, 404);

    const crossReadEnvs = await app.inject({
      method: 'GET',
      url: `/api/v1/services/projects/${orgAProjectId}/environments`,
      headers: { authorization: `Bearer ${orgBOwnerToken}` },
    });
    assert.equal(crossReadEnvs.statusCode, 404);

    // Org A cannot create environment, service, or dependency referencing Org B -> 404
    const crossCreateEnv = await app.inject({
      method: 'POST',
      url: `/api/v1/services/projects/${orgBProjectId}/environments`,
      headers: { authorization: `Bearer ${orgAOwnerToken}` },
      payload: { name: 'Hijack', slug: 'hijack', type: 'STAGING' },
    });
    assert.equal(crossCreateEnv.statusCode, 404);

    const crossCreateSvc = await app.inject({
      method: 'POST',
      url: '/api/v1/services',
      headers: { authorization: `Bearer ${orgAOwnerToken}` },
      payload: {
        projectId: orgBProjectId,
        environmentId: orgBEnvId,
        name: 'Hijack Svc',
        slug: `${runPrefix}-hijack`,
      },
    });
    assert.equal(crossCreateSvc.statusCode, 404);

    const crossCreateDep = await app.inject({
      method: 'POST',
      url: '/api/v1/services/dependencies',
      headers: { authorization: `Bearer ${orgAOwnerToken}` },
      payload: { upstreamServiceId: orgASvc1Id, downstreamServiceId: orgBSvcId },
    });
    assert.equal(crossCreateDep.statusCode, 404);

    // Direct PostgreSQL checks:
    // (a) Unbound incidentiq_app SELECT fails closed (0 rows)
    const unboundRows = await databaseService.db.select().from(schema.services);
    assert.equal(unboundRows.length, 0);

    // (b) RLS WITH CHECK blocks inserting Org A row while bound to Org B (42501)
    let rlsErrCode: string | undefined;
    await assert.rejects(
      () =>
        databaseService!.withTenant(orgBId, (tx) =>
          tx.insert(schema.projects).values({
            organizationId: orgAId,
            name: 'Spoofed Org A Project',
            slug: `${runPrefix}-rls-spoof`,
          }),
        ),
      (err) => {
        rlsErrCode = getPgCode(err);
        return rlsErrCode === '42501';
      },
    );
    assert.equal(rlsErrCode, '42501');

    // (c) Composite FK blocks inserting Org A service referencing Org B project/env (23503)
    let fkErrCode: string | undefined;
    await assert.rejects(
      () =>
        databaseService!.withTenant(orgAId, (tx) =>
          tx.insert(schema.services).values({
            organizationId: orgAId,
            projectId: orgBProjectId,
            environmentId: orgBEnvId,
            name: 'FK Cross Tenant',
            slug: `${runPrefix}-fk-cross`,
          }),
        ),
      (err) => {
        fkErrCode = getPgCode(err);
        return fkErrCode === '23503';
      },
    );
    assert.equal(fkErrCode, '23503');
    console.log('[SCENARIO_3_PG_CODES]', JSON.stringify({ rlsErrCode, fkErrCode }));
  });

  test('Scenario 4: Duplicate slugs/dependencies return 409 (23505) and self-loop fails check constraint (400 / 23514)', async () => {
    assert.ok(app && databaseService);

    const dupProj = await app.inject({
      method: 'POST',
      url: '/api/v1/services/projects',
      headers: { authorization: `Bearer ${orgAOwnerToken}` },
      payload: { name: 'Dup Core', slug: `${runPrefix}-core` },
    });
    assert.equal(dupProj.statusCode, 409);

    const dupEnv = await app.inject({
      method: 'POST',
      url: `/api/v1/services/projects/${orgAProjectId}/environments`,
      headers: { authorization: `Bearer ${orgAOwnerToken}` },
      payload: { name: 'Dup Prod', slug: 'production', type: 'PRODUCTION' },
    });
    assert.equal(dupEnv.statusCode, 409);

    const dupSvc = await app.inject({
      method: 'POST',
      url: '/api/v1/services',
      headers: { authorization: `Bearer ${orgAServiceOwnerToken}` },
      payload: {
        projectId: orgAProjectId,
        environmentId: orgAEnvProdId,
        name: 'Dup Gateway',
        slug: `${runPrefix}-gateway`,
      },
    });
    assert.equal(dupSvc.statusCode, 409);

    const dupDep = await app.inject({
      method: 'POST',
      url: '/api/v1/services/dependencies',
      headers: { authorization: `Bearer ${orgAServiceOwnerToken}` },
      payload: { upstreamServiceId: orgASvc1Id, downstreamServiceId: orgASvc2Id },
    });
    assert.equal(dupDep.statusCode, 409);

    // Self-dependency HTTP -> 400; direct Postgres CHECK -> 23514
    const selfHttp = await app.inject({
      method: 'POST',
      url: '/api/v1/services/dependencies',
      headers: { authorization: `Bearer ${orgAServiceOwnerToken}` },
      payload: { upstreamServiceId: orgASvc1Id, downstreamServiceId: orgASvc1Id },
    });
    assert.equal(selfHttp.statusCode, 400);

    let checkErrCode: string | undefined;
    await assert.rejects(
      () =>
        databaseService!.withTenant(orgAId, (tx) =>
          tx.insert(schema.serviceDependencies).values({
            organizationId: orgAId,
            upstreamServiceId: orgASvc1Id,
            downstreamServiceId: orgASvc1Id,
          }),
        ),
      (err) => {
        checkErrCode = getPgCode(err);
        return checkErrCode === '23514';
      },
    );
    assert.equal(checkErrCode, '23514');
    console.log('[SCENARIO_4_PG_CODES]', JSON.stringify({ checkErrCode }));
  });

  test('Scenario 5: Real ServicesService.createProject rolls back domain insert in PostgreSQL when audit_logs insert fails (23503)', async () => {
    assert.ok(servicesService && databaseService);

    const probeSlug = `${runPrefix}-rollback-probe`;
    const missingUserId = randomUUID();
    let rollbackPgCode: string | undefined;

    await assert.rejects(
      () =>
        servicesService!.createProject(
          {
            userId: missingUserId,
            organizationId: orgAId,
            role: 'ORGANIZATION_OWNER',
            email: `${runPrefix}-missing@example.com`,
          },
          {
            name: 'Rollback Probe Project',
            slug: probeSlug,
            description: 'Must roll back cleanly when audit_logs FK fails',
          },
        ),
      (err) => {
        rollbackPgCode = getPgCode(err);
        return rollbackPgCode === '23503';
      },
    );
    assert.equal(rollbackPgCode, '23503');

    // Confirm project row was rolled back cleanly and no audit record exists
    const persistedProjects = await databaseService.withTenant(orgAId, (tx) =>
      tx
        .select({ id: schema.projects.id })
        .from(schema.projects)
        .where(
          and(
            eq(schema.projects.organizationId, orgAId),
            eq(schema.projects.slug, probeSlug),
          ),
        ),
    );
    assert.equal(persistedProjects.length, 0);

    const auditRows = await databaseService.withTenant(orgAId, (tx) =>
      tx
        .select({ id: schema.auditLogs.id })
        .from(schema.auditLogs)
        .where(
          and(
            eq(schema.auditLogs.organizationId, orgAId),
            eq(schema.auditLogs.userId, missingUserId),
          ),
        ),
    );
    assert.equal(auditRows.length, 0);
    console.log('[SCENARIO_5_ROLLBACK]', JSON.stringify({ rollbackPgCode, persistedProjects: 0, auditRows: 0 }));
  });

  test('Scenario 6: incidentiq_app cannot tamper with append-only audit_logs (42501 on UPDATE and DELETE)', async () => {
    assert.ok(databaseService);
    assert.ok(manifest.auditLogIds.length > 0);
    const targetAuditId = manifest.auditLogIds[0];

    let updateCode: string | undefined;
    await assert.rejects(
      () =>
        databaseService!.withTenant(orgAId, (tx) =>
          tx
            .update(schema.auditLogs)
            .set({ action: 'TAMPERED' })
            .where(eq(schema.auditLogs.id, targetAuditId)),
        ),
      (err) => {
        updateCode = getPgCode(err);
        return updateCode === '42501';
      },
    );
    assert.equal(updateCode, '42501');

    let deleteCode: string | undefined;
    await assert.rejects(
      () =>
        databaseService!.withTenant(orgAId, (tx) =>
          tx
            .delete(schema.auditLogs)
            .where(eq(schema.auditLogs.id, targetAuditId)),
        ),
      (err) => {
        deleteCode = getPgCode(err);
        return deleteCode === '42501';
      },
    );
    assert.equal(deleteCode, '42501');
    console.log('[SCENARIO_6_AUDIT_APPEND_ONLY]', JSON.stringify({ updateCode, deleteCode }));
  });
}
