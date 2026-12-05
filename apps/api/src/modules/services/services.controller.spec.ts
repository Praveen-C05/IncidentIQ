import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { UnauthorizedException } from '@nestjs/common';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { UserRole } from '@incidentiq/shared';
import { PgDialect } from 'drizzle-orm/pg-core';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { DatabaseService } from '../../database/database.service';
import {
  auditLogs,
  environments,
  projects,
  serviceDependencies,
  services,
} from '../../database/schema';
import { AuthService } from '../auth/auth.service';
import type { AuthContext } from '../auth/auth.types';
import { RolesGuard } from '../auth/guards/roles.guard';
import { TenantAuthGuard } from '../auth/guards/tenant-auth.guard';
import { ServicesController } from './services.controller';
import { ServicesService } from './services.service';

const ORG_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ORG_EMPTY = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const PROJ_A_1 = '10000000-0000-4000-8000-000000000001';
const PROJ_A_2 = '10000000-0000-4000-8000-000000000002';
const PROJ_B_1 = '20000000-0000-4000-8000-000000000001';

const ENV_A_PROD = '11000000-0000-4000-8000-000000000001';
const ENV_A_STAGE = '11000000-0000-4000-8000-000000000002';
const ENV_A_PROJ2_PROD = '11000000-0000-4000-8000-000000000003';
const ENV_B_PROD = '21000000-0000-4000-8000-000000000001';

const SVC_A_1 = '11100000-0000-4000-8000-000000000001';
const SVC_A_2 = '11100000-0000-4000-8000-000000000002';
const SVC_A_3 = '11100000-0000-4000-8000-000000000003';
const SVC_B_1 = '21100000-0000-4000-8000-000000000001';

const DEP_A_1 = '11110000-0000-4000-8000-000000000001';
const DEP_B_1 = '21110000-0000-4000-8000-000000000001';

const UNKNOWN_UUID = '99999999-9999-4999-8999-999999999999';

const NOW = new Date('2026-12-05T10:00:00.000Z');

type Row = Record<string, unknown>;

function makeSeedData() {
  const initialProjects: Row[] = [
    {
      id: PROJ_A_1,
      organizationId: ORG_A,
      name: 'Core Platform',
      slug: 'core-platform',
      description: 'Tenant A platform services',
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: PROJ_A_2,
      organizationId: ORG_A,
      name: 'Analytics Pipeline',
      slug: 'analytics-pipeline',
      description: 'Tenant A secondary project',
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: PROJ_B_1,
      organizationId: ORG_B,
      name: 'Tenant B Billing',
      slug: 'tenant-b-billing',
      description: 'Tenant B confidential project',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];

  const initialEnvironments: Row[] = [
    {
      id: ENV_A_PROD,
      organizationId: ORG_A,
      projectId: PROJ_A_1,
      name: 'Production',
      slug: 'production',
      type: 'PRODUCTION',
      createdAt: NOW,
    },
    {
      id: ENV_A_STAGE,
      organizationId: ORG_A,
      projectId: PROJ_A_1,
      name: 'Staging',
      slug: 'staging',
      type: 'STAGING',
      createdAt: NOW,
    },
    {
      id: ENV_A_PROJ2_PROD,
      organizationId: ORG_A,
      projectId: PROJ_A_2,
      name: 'Production',
      slug: 'production',
      type: 'PRODUCTION',
      createdAt: NOW,
    },
    {
      id: ENV_B_PROD,
      organizationId: ORG_B,
      projectId: PROJ_B_1,
      name: 'Production',
      slug: 'production',
      type: 'PRODUCTION',
      createdAt: NOW,
    },
  ];

  const initialServices: Row[] = [
    {
      id: SVC_A_1,
      organizationId: ORG_A,
      projectId: PROJ_A_1,
      environmentId: ENV_A_PROD,
      name: 'API Gateway',
      slug: 'api-gateway',
      description: 'Tenant A ingress gateway',
      healthStatus: 'HEALTHY',
      tier: 1,
      repositoryUrl: 'https://github.com/org-a/api-gateway',
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: SVC_A_2,
      organizationId: ORG_A,
      projectId: PROJ_A_1,
      environmentId: ENV_A_STAGE,
      name: 'Orders API',
      slug: 'orders-api',
      description: 'Tenant A orders service',
      healthStatus: 'DEGRADED',
      tier: 2,
      repositoryUrl: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: SVC_A_3,
      organizationId: ORG_A,
      projectId: PROJ_A_1,
      environmentId: ENV_A_PROD,
      name: 'Billing Worker',
      slug: 'billing-worker',
      description: 'Tenant A billing worker',
      healthStatus: 'HEALTHY',
      tier: 2,
      repositoryUrl: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: SVC_B_1,
      organizationId: ORG_B,
      projectId: PROJ_B_1,
      environmentId: ENV_B_PROD,
      name: 'Secret Ledger',
      slug: 'secret-ledger',
      description: 'Tenant B private ledger',
      healthStatus: 'HEALTHY',
      tier: 1,
      repositoryUrl: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];

  const initialDependencies: Row[] = [
    {
      id: DEP_A_1,
      organizationId: ORG_A,
      upstreamServiceId: SVC_A_1,
      downstreamServiceId: SVC_A_2,
      dependencyType: 'SYNCHRONOUS_HTTP',
      isCritical: true,
      createdAt: NOW,
    },
    {
      id: DEP_B_1,
      organizationId: ORG_B,
      upstreamServiceId: SVC_B_1,
      downstreamServiceId: SVC_A_2, // Cross-tenant edge fixture that RLS/org filtering must never expose
      dependencyType: 'GRPC',
      isCritical: false,
      createdAt: NOW,
    },
  ];

  return {
    projects: initialProjects,
    environments: initialEnvironments,
    services: initialServices,
    dependencies: initialDependencies,
    auditLogs: [] as Row[],
  };
}

function createPgError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

function createTenantAwareMockDatabaseService(seedOverride?: ReturnType<typeof makeSeedData>) {
  const dialect = new PgDialect();
  const state = seedOverride ?? makeSeedData();
  const withTenantCalls: string[] = [];
  let failAuditLogInsert = false;
  let injectedInsertError: { table: unknown; error: Error } | null = null;

  function extractSqlConditions(whereExpr: unknown): {
    sqlText: string;
    params: unknown[];
  } {
    if (!whereExpr) {
      return { sqlText: '', params: [] };
    }
    const query = dialect.sqlToQuery(
      whereExpr as Parameters<PgDialect['sqlToQuery']>[0],
    );
    return { sqlText: query.sql, params: query.params };
  }

  function matchEqConditions(
    tableName: string,
    whereExpr: unknown,
    activeTenantId: string,
    row: Row,
  ): boolean {
    if (row.organizationId !== activeTenantId) {
      return false;
    }

    const { sqlText, params } = extractSqlConditions(whereExpr);
    const matchesColumnParam = (colSql: string): string[] => {
      const regex = new RegExp(
        `"${tableName}"\\."${colSql}"\\s*=\\s*\\$(\\d+)`,
        'g',
      );
      const values: string[] = [];
      let match: RegExpExecArray | null;
      while ((match = regex.exec(sqlText)) !== null) {
        const idx = Number(match[1]) - 1;
        values.push(String(params[idx]));
      }
      return values;
    };

    for (const idVal of matchesColumnParam('id')) {
      if (row.id !== idVal) return false;
    }
    for (const projVal of matchesColumnParam('project_id')) {
      if (row.projectId !== projVal) return false;
    }
    for (const envVal of matchesColumnParam('environment_id')) {
      if (row.environmentId !== envVal) return false;
    }
    for (const orgVal of matchesColumnParam('organization_id')) {
      if (row.organizationId !== orgVal) return false;
    }

    if (tableName === 'services') {
      const inRegex = /"services"\."id"\s+in\s+\(([^)]+)\)/g;
      let m: RegExpExecArray | null;
      while ((m = inRegex.exec(sqlText)) !== null) {
        const allowed = new Set(
          [...m[1].matchAll(/\$(\d+)/g)].map((x) =>
            String(params[Number(x[1]) - 1]),
          ),
        );
        if (!allowed.has(String(row.id))) return false;
      }
    }

    if (tableName === 'service_dependencies') {
      const inRegex =
        /"service_dependencies"\."(upstream_service_id|downstream_service_id)"\s+in\s+\(([^)]+)\)/g;
      const inChecks: Array<{
        field: 'upstreamServiceId' | 'downstreamServiceId';
        allowed: Set<string>;
      }> = [];
      let m: RegExpExecArray | null;
      while ((m = inRegex.exec(sqlText)) !== null) {
        const field =
          m[1] === 'upstream_service_id'
            ? 'upstreamServiceId'
            : 'downstreamServiceId';
        const idxs = [...m[2].matchAll(/\$(\d+)/g)].map((x) =>
          String(params[Number(x[1]) - 1]),
        );
        inChecks.push({ field, allowed: new Set(idxs) });
      }
      if (inChecks.length === 2 && sqlText.includes(' or (')) {
        const ok = inChecks.some((c) => c.allowed.has(String(row[c.field])));
        if (!ok) return false;
      } else {
        for (const c of inChecks) {
          if (!c.allowed.has(String(row[c.field]))) return false;
        }
      }
    }

    return true;
  }

  return {
    state,
    withTenantCalls,
    setFailAuditLogInsert: (shouldFail: boolean) => {
      failAuditLogInsert = shouldFail;
    },
    setInjectedInsertError: (table: unknown, error: Error | null) => {
      injectedInsertError = error ? { table, error } : null;
    },
    withTenant: async <T>(
      organizationId: string,
      callback: (tx: unknown) => Promise<T>,
    ): Promise<T> => {
      withTenantCalls.push(organizationId);

      // Transactional snapshot: rolled back automatically if callback throws.
      const txState = {
        projects: state.projects.map((r) => ({ ...r })),
        environments: state.environments.map((r) => ({ ...r })),
        services: state.services.map((r) => ({ ...r })),
        dependencies: state.dependencies.map((r) => ({ ...r })),
        auditLogs: state.auditLogs.map((r) => ({ ...r })),
      };

      const tx = {
        select: () => ({
          from: (table: unknown) => {
            let tableName = '';
            let sourceRows: Row[] = [];
            if (table === services) {
              tableName = 'services';
              sourceRows = txState.services;
            } else if (table === projects) {
              tableName = 'projects';
              sourceRows = txState.projects;
            } else if (table === environments) {
              tableName = 'environments';
              sourceRows = txState.environments;
            } else if (table === serviceDependencies) {
              tableName = 'service_dependencies';
              sourceRows = txState.dependencies;
            } else if (table === auditLogs) {
              tableName = 'audit_logs';
              sourceRows = txState.auditLogs;
            }

            let whereExpr: unknown = null;
            let joinedEnv = false;

            const execute = () => {
              const filtered = sourceRows.filter((row) =>
                matchEqConditions(tableName, whereExpr, organizationId, row),
              );
              if (tableName === 'services' && joinedEnv) {
                return filtered.map((svc) => {
                  const env = txState.environments.find(
                    (e) =>
                      e.id === svc.environmentId &&
                      e.organizationId === organizationId,
                  );
                  return {
                    ...svc,
                    environmentType: env?.type ?? null,
                    environmentName: env?.name ?? null,
                  };
                });
              }
              return filtered;
            };

            const builder = {
              leftJoin: (joinTable: unknown) => {
                if (joinTable === environments) {
                  joinedEnv = true;
                }
                return builder;
              },
              where: (expr: unknown) => {
                whereExpr = expr;
                return builder;
              },
              orderBy: () => execute(),
              then: (
                resolve: (value: unknown) => unknown,
                reject?: (reason: unknown) => unknown,
              ) => Promise.resolve(execute()).then(resolve, reject),
            };

            return builder;
          },
        }),
        insert: (table: unknown) => ({
          values: (valuesInput: Row) => {
            const executeInsert = () => {
              if (injectedInsertError && injectedInsertError.table === table) {
                throw injectedInsertError.error;
              }
              if (valuesInput.organizationId !== organizationId) {
                throw createPgError('42501', 'new row violates row-level security policy');
              }

              const now = new Date('2026-12-05T12:45:00.000Z');

              if (table === projects) {
                const dup = txState.projects.some(
                  (p) =>
                    p.organizationId === valuesInput.organizationId &&
                    p.slug === valuesInput.slug,
                );
                if (dup) {
                  throw createPgError('23505', 'duplicate key value violates unique constraint "projects_organization_id_slug_unique"');
                }
                const record: Row = {
                  id: randomUUID(),
                  organizationId: valuesInput.organizationId,
                  name: valuesInput.name,
                  slug: valuesInput.slug,
                  description: valuesInput.description ?? null,
                  createdAt: now,
                  updatedAt: now,
                };
                txState.projects.push(record);
                return [record];
              }

              if (table === environments) {
                const projOk = txState.projects.some(
                  (p) =>
                    p.organizationId === valuesInput.organizationId &&
                    p.id === valuesInput.projectId,
                );
                if (!projOk) {
                  throw createPgError('23503', 'insert or update on table "environments" violates foreign key constraint');
                }
                const dup = txState.environments.some(
                  (e) =>
                    e.projectId === valuesInput.projectId &&
                    e.slug === valuesInput.slug,
                );
                if (dup) {
                  throw createPgError('23505', 'duplicate key value violates unique constraint "environments_project_id_slug_unique"');
                }
                const record: Row = {
                  id: randomUUID(),
                  organizationId: valuesInput.organizationId,
                  projectId: valuesInput.projectId,
                  name: valuesInput.name,
                  slug: valuesInput.slug,
                  type: valuesInput.type,
                  createdAt: now,
                };
                txState.environments.push(record);
                return [record];
              }

              if (table === services) {
                const envOk = txState.environments.some(
                  (e) =>
                    e.organizationId === valuesInput.organizationId &&
                    e.projectId === valuesInput.projectId &&
                    e.id === valuesInput.environmentId,
                );
                if (!envOk) {
                  throw createPgError('23503', 'insert or update on table "services" violates foreign key constraint');
                }
                const dup = txState.services.some(
                  (s) =>
                    s.environmentId === valuesInput.environmentId &&
                    s.slug === valuesInput.slug,
                );
                if (dup) {
                  throw createPgError('23505', 'duplicate key value violates unique constraint "services_environment_id_slug_unique"');
                }
                const record: Row = {
                  id: randomUUID(),
                  organizationId: valuesInput.organizationId,
                  projectId: valuesInput.projectId,
                  environmentId: valuesInput.environmentId,
                  name: valuesInput.name,
                  slug: valuesInput.slug,
                  description: valuesInput.description ?? null,
                  healthStatus: 'HEALTHY',
                  tier: valuesInput.tier ?? 2,
                  repositoryUrl: valuesInput.repositoryUrl ?? null,
                  createdAt: now,
                  updatedAt: now,
                };
                txState.services.push(record);
                return [record];
              }

              if (table === serviceDependencies) {
                if (valuesInput.upstreamServiceId === valuesInput.downstreamServiceId) {
                  throw createPgError('23514', 'new row violates check constraint "service_dependencies_no_self_loop"');
                }
                const upOk = txState.services.some(
                  (s) =>
                    s.organizationId === valuesInput.organizationId &&
                    s.id === valuesInput.upstreamServiceId,
                );
                const downOk = txState.services.some(
                  (s) =>
                    s.organizationId === valuesInput.organizationId &&
                    s.id === valuesInput.downstreamServiceId,
                );
                if (!upOk || !downOk) {
                  throw createPgError('23503', 'insert or update on table "service_dependencies" violates foreign key constraint');
                }
                const dup = txState.dependencies.some(
                  (d) =>
                    d.upstreamServiceId === valuesInput.upstreamServiceId &&
                    d.downstreamServiceId === valuesInput.downstreamServiceId,
                );
                if (dup) {
                  throw createPgError('23505', 'duplicate key value violates unique constraint "service_dependencies_upstream_downstream_unique"');
                }
                const record: Row = {
                  id: randomUUID(),
                  organizationId: valuesInput.organizationId,
                  upstreamServiceId: valuesInput.upstreamServiceId,
                  downstreamServiceId: valuesInput.downstreamServiceId,
                  dependencyType: valuesInput.dependencyType ?? 'SYNCHRONOUS_HTTP',
                  isCritical: valuesInput.isCritical ?? true,
                  createdAt: now,
                };
                txState.dependencies.push(record);
                return [record];
              }

              if (table === auditLogs) {
                if (failAuditLogInsert) {
                  throw new Error('Simulated audit_logs insertion failure');
                }
                const record: Row = {
                  id: randomUUID(),
                  organizationId: valuesInput.organizationId,
                  userId: valuesInput.userId ?? null,
                  action: valuesInput.action,
                  resourceType: valuesInput.resourceType,
                  resourceId: valuesInput.resourceId,
                  details: valuesInput.details ?? {},
                  ipAddress: valuesInput.ipAddress ?? null,
                  userAgent: valuesInput.userAgent ?? null,
                  createdAt: now,
                };
                txState.auditLogs.push(record);
                return [record];
              }

              return [];
            };

            return {
              returning: () => Promise.resolve().then(executeInsert),
              then: (
                resolve: (value: unknown) => unknown,
                reject?: (reason: unknown) => unknown,
              ) => Promise.resolve().then(executeInsert).then(resolve, reject),
            };
          },
        }),
      };

      const result = await callback(tx);
      // Commit transaction snapshot only after callback resolves.
      state.projects = txState.projects;
      state.environments = txState.environments;
      state.services = txState.services;
      state.dependencies = txState.dependencies;
      state.auditLogs = txState.auditLogs;
      return result;
    },
  };
}

const TOKEN_IDENTITIES: Record<string, AuthContext> = {
  'token-org-a-owner': {
    userId: 'aaaa1111-1111-4111-8111-111111111111',
    organizationId: ORG_A,
    role: 'ORGANIZATION_OWNER',
    email: 'owner-a@example.com',
  },
  'token-org-a-admin': {
    userId: 'aaaa2222-2222-4222-8222-222222222222',
    organizationId: ORG_A,
    role: 'ORGANIZATION_ADMIN',
    email: 'admin-a@example.com',
  },
  'token-org-a-platform': {
    userId: 'aaaa3333-3333-4333-8333-333333333333',
    organizationId: ORG_A,
    role: 'PLATFORM_OPERATOR',
    email: 'platform-a@example.com',
  },
  'token-org-a-service-owner': {
    userId: 'aaaa4444-4444-4444-8444-444444444444',
    organizationId: ORG_A,
    role: 'SERVICE_OWNER',
    email: 'svc-owner-a@example.com',
  },
  'token-org-a-responder': {
    userId: 'aaaa5555-5555-4555-8555-555555555555',
    organizationId: ORG_A,
    role: 'SRE_RESPONDER',
    email: 'responder-a@example.com',
  },
  'token-org-a-viewer': {
    userId: 'aaaa6666-6666-4666-8666-666666666666',
    organizationId: ORG_A,
    role: 'VIEWER',
    email: 'viewer-a@example.com',
  },
  'token-org-b-owner': {
    userId: 'bbbb1111-1111-4111-8111-111111111111',
    organizationId: ORG_B,
    role: 'ORGANIZATION_OWNER',
    email: 'owner-b@example.com',
  },
  'token-org-empty': {
    userId: 'cccc1111-1111-4111-8111-111111111111',
    organizationId: ORG_EMPTY,
    role: 'ORGANIZATION_OWNER',
    email: 'owner-empty@example.com',
  },
  'token-invalid-role': {
    userId: 'dddd1111-1111-4111-8111-111111111111',
    organizationId: ORG_A,
    role: 'UNTRUSTED_GUEST' as UserRole,
    email: 'guest@example.com',
  },
};

async function createServicesTestApp() {
  const dbMock = createTenantAwareMockDatabaseService();

  const authServiceMock = {
    verifyAccessToken: async (token: string) => {
      const ctx = TOKEN_IDENTITIES[token];
      if (!ctx) {
        throw new UnauthorizedException('Invalid or expired access token');
      }
      return {
        userId: ctx.userId,
        organizationId: ctx.organizationId,
        email: ctx.email,
      };
    },
    resolveAuthContext: async (userId: string, organizationId: string) => {
      const ctx = Object.values(TOKEN_IDENTITIES).find(
        (c) => c.userId === userId && c.organizationId === organizationId,
      );
      if (!ctx) {
        throw new UnauthorizedException('Membership not found');
      }
      return ctx;
    },
  };

  const moduleRef = await Test.createTestingModule({
    controllers: [ServicesController],
    providers: [
      ServicesService,
      TenantAuthGuard,
      RolesGuard,
      { provide: DatabaseService, useValue: dbMock },
      { provide: AuthService, useValue: authServiceMock },
    ],
  }).compile();

  const app: NestFastifyApplication =
    moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
  app.useGlobalPipes(new ZodValidationPipe());
  app.setGlobalPrefix('api/v1');
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return { app, dbMock };
}

test('Services read and write endpoints reject unauthenticated requests with 401', async () => {
  const { app, dbMock } = await createServicesTestApp();

  try {
    const requests: Array<{
      method: 'GET' | 'POST';
      url: string;
      payload?: Record<string, unknown>;
    }> = [
      { method: 'GET', url: '/api/v1/services' },
      { method: 'GET', url: '/api/v1/services/topology' },
      { method: 'GET', url: '/api/v1/services/projects' },
      { method: 'GET', url: '/api/v1/services/environments' },
      {
        method: 'GET',
        url: `/api/v1/services/projects/${PROJ_A_1}/environments`,
      },
      { method: 'GET', url: `/api/v1/services/${SVC_A_1}` },
      {
        method: 'POST',
        url: '/api/v1/services/projects',
        payload: { name: 'Unauth Proj', slug: 'unauth-proj' },
      },
      {
        method: 'POST',
        url: `/api/v1/services/projects/${PROJ_A_1}/environments`,
        payload: { name: 'QA', slug: 'qa', type: 'STAGING' },
      },
      {
        method: 'POST',
        url: '/api/v1/services',
        payload: {
          projectId: PROJ_A_1,
          environmentId: ENV_A_PROD,
          name: 'Unauth Svc',
          slug: 'unauth-svc',
        },
      },
      {
        method: 'POST',
        url: '/api/v1/services/dependencies',
        payload: {
          upstreamServiceId: SVC_A_1,
          downstreamServiceId: SVC_A_3,
        },
      },
    ];

    for (const req of requests) {
      const noHeader = await app.inject(req);
      assert.equal(noHeader.statusCode, 401, `Expected 401 on ${req.method} ${req.url}`);

      const badToken = await app.inject({
        ...req,
        headers: { authorization: 'Bearer invalid-token' },
      });
      assert.equal(
        badToken.statusCode,
        401,
        `Expected 401 on invalid token for ${req.method} ${req.url}`,
      );
    }

    assert.equal(dbMock.withTenantCalls.length, 0);
  } finally {
    await app.close();
  }
});

test('Services read endpoints reject unpermitted roles with 403', async () => {
  const { app, dbMock } = await createServicesTestApp();

  try {
    const routes = [
      '/api/v1/services',
      '/api/v1/services/topology',
      '/api/v1/services/projects',
      '/api/v1/services/environments',
      `/api/v1/services/projects/${PROJ_A_1}/environments`,
      `/api/v1/services/${SVC_A_1}`,
    ];

    for (const url of routes) {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: 'Bearer token-invalid-role' },
      });
      assert.equal(res.statusCode, 403, `Expected 403 on ${url}`);
    }

    assert.equal(dbMock.withTenantCalls.length, 0);
  } finally {
    await app.close();
  }
});

test('Services query validation rejects unexpected params and malformed UUID filters with 400', async () => {
  const { app, dbMock } = await createServicesTestApp();

  try {
    const invalidUrls = [
      `/api/v1/services?organizationId=${ORG_B}`,
      `/api/v1/services/topology?organizationId=${ORG_B}`,
      `/api/v1/services/environments?organizationId=${ORG_B}`,
      '/api/v1/services?unexpectedKey=foo',
      '/api/v1/services?projectId=not-a-uuid',
      '/api/v1/services?environmentId=not-a-uuid',
      '/api/v1/services/topology?projectId=not-a-uuid',
      '/api/v1/services/topology?environmentId=not-a-uuid',
      '/api/v1/services/environments?projectId=not-a-uuid',
    ];

    for (const url of invalidUrls) {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: 'Bearer token-org-a-viewer' },
      });
      assert.equal(res.statusCode, 400, `Expected 400 on ${url}`);
    }

    assert.equal(dbMock.withTenantCalls.length, 0);
  } finally {
    await app.close();
  }
});

test('Services read endpoints return organization-scoped data and scope dependencies to filtered service set', async () => {
  const { app, dbMock } = await createServicesTestApp();

  try {
    const svcRes = await app.inject({
      method: 'GET',
      url: '/api/v1/services',
      headers: { authorization: 'Bearer token-org-a-viewer' },
    });
    assert.equal(svcRes.statusCode, 200);
    const svcList = svcRes.json();
    assert.equal(svcList.length, 3);
    assert.ok(
      svcList.every((s: { organizationId: string }) => s.organizationId === ORG_A),
    );
    assert.equal(svcList[0].slug, 'api-gateway');
    assert.deepEqual(svcList[0].downstreamDependencies, [SVC_A_2]);
    assert.equal(svcList[0].environment, 'PRODUCTION');

    // Filtered by projectId preserves dependencies within the project's returned set
    const byProjectRes = await app.inject({
      method: 'GET',
      url: `/api/v1/services?projectId=${PROJ_A_1}`,
      headers: { authorization: 'Bearer token-org-a-viewer' },
    });
    assert.equal(byProjectRes.statusCode, 200);
    assert.equal(byProjectRes.json().length, 3);
    assert.deepEqual(byProjectRes.json()[0].downstreamDependencies, [SVC_A_2]);

    // Filtered by environmentId excludes dependencies pointing to sibling environments
    const filteredRes = await app.inject({
      method: 'GET',
      url: `/api/v1/services?environmentId=${ENV_A_STAGE}`,
      headers: { authorization: 'Bearer token-org-a-viewer' },
    });
    assert.equal(filteredRes.statusCode, 200);
    const filteredList = filteredRes.json();
    assert.equal(filteredList.length, 1);
    assert.equal(filteredList[0].id, SVC_A_2);
    assert.deepEqual(filteredList[0].upstreamDependencies, []);
    assert.deepEqual(filteredList[0].downstreamDependencies, []);

    // Topology graph is tenant-scoped
    const topoRes = await app.inject({
      method: 'GET',
      url: '/api/v1/services/topology',
      headers: { authorization: 'Bearer token-org-a-viewer' },
    });
    assert.equal(topoRes.statusCode, 200);
    const topo = topoRes.json();
    assert.equal(topo.nodes.length, 3);
    assert.equal(topo.edges.length, 1);
    assert.equal(topo.edges[0].source, SVC_A_1);
    assert.equal(topo.edges[0].target, SVC_A_2);

    // Projects and environments are tenant-scoped
    const projRes = await app.inject({
      method: 'GET',
      url: '/api/v1/services/projects',
      headers: { authorization: 'Bearer token-org-a-owner' },
    });
    assert.equal(projRes.statusCode, 200);
    const projectsBody = projRes.json() as Array<{
      id: string;
      environments: Array<{ id: string }>;
    }>;
    assert.equal(projectsBody.length, 2);
    assert.equal(
      projectsBody.find((p) => p.id === PROJ_A_1)?.environments.length,
      2,
    );
    assert.equal(
      projectsBody.find((p) => p.id === PROJ_A_2)?.environments.length,
      1,
    );

    const envRes = await app.inject({
      method: 'GET',
      url: `/api/v1/services/projects/${PROJ_A_1}/environments`,
      headers: { authorization: 'Bearer token-org-a-viewer' },
    });
    assert.equal(envRes.statusCode, 200);
    assert.equal(envRes.json().length, 2);

    assert.ok(dbMock.withTenantCalls.every((orgId) => orgId === ORG_A));
    assert.equal(dbMock.withTenantCalls.length, 6);
  } finally {
    await app.close();
  }
});

test('Topology and service lists exclude edges referencing another organization service', async () => {
  const { app, dbMock } = await createServicesTestApp();

  try {
    const topoOrgB = await app.inject({
      method: 'GET',
      url: '/api/v1/services/topology',
      headers: { authorization: 'Bearer token-org-b-owner' },
    });
    assert.equal(topoOrgB.statusCode, 200);
    const topoBody = topoOrgB.json();
    assert.equal(topoBody.nodes.length, 1);
    assert.equal(topoBody.nodes[0].id, SVC_B_1);
    assert.deepEqual(topoBody.edges, []);

    const svcOrgB = await app.inject({
      method: 'GET',
      url: '/api/v1/services',
      headers: { authorization: 'Bearer token-org-b-owner' },
    });
    assert.equal(svcOrgB.statusCode, 200);
    const svcBody = svcOrgB.json();
    assert.equal(svcBody.length, 1);
    assert.equal(svcBody[0].id, SVC_B_1);
    assert.deepEqual(svcBody[0].upstreamDependencies, []);
    assert.deepEqual(svcBody[0].downstreamDependencies, []);

    assert.deepEqual(dbMock.withTenantCalls, [ORG_B, ORG_B]);
  } finally {
    await app.close();
  }
});

test('Cross-tenant service, project-environment, and unknown IDs return 404 (never fall back to first record)', async () => {
  const { app, dbMock } = await createServicesTestApp();

  try {
    const crossService = await app.inject({
      method: 'GET',
      url: `/api/v1/services/${SVC_B_1}`,
      headers: { authorization: 'Bearer token-org-a-owner' },
    });
    assert.equal(crossService.statusCode, 404);

    const crossProjectEnvs = await app.inject({
      method: 'GET',
      url: `/api/v1/services/projects/${PROJ_B_1}/environments`,
      headers: { authorization: 'Bearer token-org-a-owner' },
    });
    assert.equal(crossProjectEnvs.statusCode, 404);

    const unknownService = await app.inject({
      method: 'GET',
      url: `/api/v1/services/${UNKNOWN_UUID}`,
      headers: { authorization: 'Bearer token-org-a-owner' },
    });
    assert.equal(unknownService.statusCode, 404);

    const invalidServiceId = await app.inject({
      method: 'GET',
      url: '/api/v1/services/not-a-uuid',
      headers: { authorization: 'Bearer token-org-a-owner' },
    });
    assert.equal(invalidServiceId.statusCode, 400);

    const ownOrgB = await app.inject({
      method: 'GET',
      url: `/api/v1/services/${SVC_B_1}`,
      headers: { authorization: 'Bearer token-org-b-owner' },
    });
    assert.equal(ownOrgB.statusCode, 200);
    assert.equal(ownOrgB.json().id, SVC_B_1);
    assert.equal(ownOrgB.json().organizationId, ORG_B);

    assert.deepEqual(dbMock.withTenantCalls, [ORG_A, ORG_A, ORG_A, ORG_B]);
  } finally {
    await app.close();
  }
});

test('Empty tenant returns empty arrays and empty topology graph', async () => {
  const { app, dbMock } = await createServicesTestApp();

  try {
    const svcRes = await app.inject({
      method: 'GET',
      url: '/api/v1/services',
      headers: { authorization: 'Bearer token-org-empty' },
    });
    assert.equal(svcRes.statusCode, 200);
    assert.deepEqual(svcRes.json(), []);

    const topoRes = await app.inject({
      method: 'GET',
      url: '/api/v1/services/topology',
      headers: { authorization: 'Bearer token-org-empty' },
    });
    assert.equal(topoRes.statusCode, 200);
    assert.deepEqual(topoRes.json(), { nodes: [], edges: [] });

    const projRes = await app.inject({
      method: 'GET',
      url: '/api/v1/services/projects',
      headers: { authorization: 'Bearer token-org-empty' },
    });
    assert.equal(projRes.statusCode, 200);
    assert.deepEqual(projRes.json(), []);

    const envRes = await app.inject({
      method: 'GET',
      url: '/api/v1/services/environments',
      headers: { authorization: 'Bearer token-org-empty' },
    });
    assert.equal(envRes.statusCode, 200);
    assert.deepEqual(envRes.json(), []);

    assert.deepEqual(dbMock.withTenantCalls, [
      ORG_EMPTY,
      ORG_EMPTY,
      ORG_EMPTY,
      ORG_EMPTY,
    ]);
  } finally {
    await app.close();
  }
});

test('Write endpoints enforce strict method-level RBAC with 403 for disallowed roles (including VIEWER, SRE_RESPONDER, and SERVICE_OWNER on projects/environments)', async () => {
  const { app, dbMock } = await createServicesTestApp();

  try {
    // Projects creation denied for VIEWER, SRE_RESPONDER, SERVICE_OWNER
    for (const token of [
      'token-org-a-viewer',
      'token-org-a-responder',
      'token-org-a-service-owner',
    ]) {
      const projRes = await app.inject({
        method: 'POST',
        url: '/api/v1/services/projects',
        headers: { authorization: `Bearer ${token}` },
        payload: { name: 'Forbidden Proj', slug: 'forbidden-proj' },
      });
      assert.equal(projRes.statusCode, 403, `Expected 403 for ${token} creating project`);

      const envRes = await app.inject({
        method: 'POST',
        url: `/api/v1/services/projects/${PROJ_A_1}/environments`,
        headers: { authorization: `Bearer ${token}` },
        payload: { name: 'QA Env', slug: 'qa-env', type: 'STAGING' },
      });
      assert.equal(envRes.statusCode, 403, `Expected 403 for ${token} creating environment`);
    }

    // Service & dependency creation denied for VIEWER and SRE_RESPONDER
    for (const token of ['token-org-a-viewer', 'token-org-a-responder']) {
      const svcRes = await app.inject({
        method: 'POST',
        url: '/api/v1/services',
        headers: { authorization: `Bearer ${token}` },
        payload: {
          projectId: PROJ_A_1,
          environmentId: ENV_A_PROD,
          name: 'Forbidden Svc',
          slug: 'forbidden-svc',
        },
      });
      assert.equal(svcRes.statusCode, 403, `Expected 403 for ${token} creating service`);

      const depRes = await app.inject({
        method: 'POST',
        url: '/api/v1/services/dependencies',
        headers: { authorization: `Bearer ${token}` },
        payload: {
          upstreamServiceId: SVC_A_1,
          downstreamServiceId: SVC_A_3,
        },
      });
      assert.equal(depRes.statusCode, 403, `Expected 403 for ${token} creating dependency`);
    }

    assert.equal(dbMock.withTenantCalls.length, 0);
    assert.equal(dbMock.state.auditLogs.length, 0);
  } finally {
    await app.close();
  }
});

test('Permitted roles can create projects, environments, services, and dependencies with transactional audit logs', async () => {
  const { app, dbMock } = await createServicesTestApp();

  try {
    // 1. All 3 permitted roles create projects
    const projectAdminTokens = [
      'token-org-a-owner',
      'token-org-a-admin',
      'token-org-a-platform',
    ];
    for (let i = 0; i < projectAdminTokens.length; i++) {
      const token = projectAdminTokens[i];
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/services/projects',
        headers: {
          authorization: `Bearer ${token}`,
          'user-agent': 'IncidentIQ-Test/1.0',
        },
        payload: {
          name: `Created Project ${i}`,
          slug: `created-project-${i}`,
          description: 'Created by permitted role',
        },
      });
      assert.equal(res.statusCode, 201, `Expected 201 for ${token} creating project`);
      const body = res.json();
      assert.equal(body.organizationId, ORG_A);
      assert.equal(body.slug, `created-project-${i}`);
      assert.deepEqual(body.environments, []);

      const audit = dbMock.state.auditLogs.at(-1);
      assert.equal(audit?.organizationId, ORG_A);
      assert.equal(audit?.userId, TOKEN_IDENTITIES[token].userId);
      assert.equal(audit?.action, 'PROJECT_CREATED');
      assert.equal(audit?.resourceType, 'PROJECT');
      assert.equal(audit?.resourceId, body.id);
      assert.equal(audit?.userAgent, 'IncidentIQ-Test/1.0');
    }

    // 2. All 3 permitted roles create environments inside PROJ_A_1
    for (let i = 0; i < projectAdminTokens.length; i++) {
      const token = projectAdminTokens[i];
      const res = await app.inject({
        method: 'POST',
        url: `/api/v1/services/projects/${PROJ_A_1}/environments`,
        headers: { authorization: `Bearer ${token}` },
        payload: {
          name: `Preview ${i}`,
          slug: `preview-${i}`,
          type: 'DEVELOPMENT',
        },
      });
      assert.equal(res.statusCode, 201, `Expected 201 for ${token} creating environment`);
      const body = res.json();
      assert.equal(body.projectId, PROJ_A_1);
      assert.equal(body.type, 'DEVELOPMENT');

      const audit = dbMock.state.auditLogs.at(-1);
      assert.equal(audit?.userId, TOKEN_IDENTITIES[token].userId);
      assert.equal(audit?.action, 'ENVIRONMENT_CREATED');
      assert.equal(audit?.resourceType, 'ENVIRONMENT');
      assert.equal(audit?.resourceId, body.id);
    }

    // 3. All 4 permitted roles create services inside (PROJ_A_1, ENV_A_PROD)
    const serviceWriteTokens = [
      'token-org-a-owner',
      'token-org-a-admin',
      'token-org-a-platform',
      'token-org-a-service-owner',
    ];
    const createdServiceIds: string[] = [];
    for (let i = 0; i < serviceWriteTokens.length; i++) {
      const token = serviceWriteTokens[i];
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/services',
        headers: { authorization: `Bearer ${token}` },
        payload: {
          projectId: PROJ_A_1,
          environmentId: ENV_A_PROD,
          name: `Worker Service ${i}`,
          slug: `worker-service-${i}`,
          tier: 1,
          repositoryUrl:
            i === 0
              ? 'HTTPS://github.com/org-a/worker'
              : 'https://github.com/org-a/worker',
        },
      });
      assert.equal(res.statusCode, 201, `Expected 201 for ${token} creating service`);
      const body = res.json();
      createdServiceIds.push(body.id);
      assert.equal(body.organizationId, ORG_A);
      assert.equal(body.environment, 'PRODUCTION');

      const audit = dbMock.state.auditLogs.at(-1);
      assert.equal(audit?.userId, TOKEN_IDENTITIES[token].userId);
      assert.equal(audit?.action, 'SERVICE_CREATED');
      assert.equal(audit?.resourceType, 'SERVICE');
      assert.equal(audit?.resourceId, body.id);
    }

    // 4. All 4 permitted roles create distinct dependencies
    const depTargets = [
      [SVC_A_1, SVC_A_3],
      [SVC_A_2, createdServiceIds[0]],
      [SVC_A_3, createdServiceIds[1]],
      [createdServiceIds[0], createdServiceIds[2]],
    ];
    for (let i = 0; i < serviceWriteTokens.length; i++) {
      const token = serviceWriteTokens[i];
      const [upstreamServiceId, downstreamServiceId] = depTargets[i];
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/services/dependencies',
        headers: { authorization: `Bearer ${token}` },
        payload: {
          upstreamServiceId,
          downstreamServiceId,
          dependencyType: 'GRPC',
          isCritical: false,
        },
      });
      assert.equal(res.statusCode, 201, `Expected 201 for ${token} creating dependency`);
      const body = res.json();
      assert.equal(body.organizationId, ORG_A);
      assert.equal(body.dependencyType, 'GRPC');
      assert.equal(body.isCritical, false);

      const audit = dbMock.state.auditLogs.at(-1);
      assert.equal(audit?.userId, TOKEN_IDENTITIES[token].userId);
      assert.equal(audit?.action, 'SERVICE_DEPENDENCY_CREATED');
      assert.equal(audit?.resourceType, 'SERVICE_DEPENDENCY');
      assert.equal(audit?.resourceId, body.id);
    }

    assert.equal(dbMock.state.auditLogs.length, 14);
  } finally {
    await app.close();
  }
});

test('Write endpoints reject invalid payloads, unexpected fields (400), and self-dependencies (400) without DB or audit writes', async () => {
  const { app, dbMock } = await createServicesTestApp();

  try {
    const badRequests: Array<{ url: string; payload: Record<string, unknown> }> = [
      {
        url: '/api/v1/services/projects',
        payload: {
          name: 'Valid Name',
          slug: 'valid-slug',
          organizationId: ORG_B, // unexpected field rejected by .strict()
        },
      },
      {
        url: '/api/v1/services/projects',
        payload: { name: 'A', slug: 'INVALID SLUG' },
      },
      {
        url: `/api/v1/services/projects/${PROJ_A_1}/environments`,
        payload: { name: 'Dev', slug: 'dev', type: 'INVALID_ENV' },
      },
      {
        url: `/api/v1/services/projects/${PROJ_A_1}/environments`,
        payload: { name: 'Dev', slug: 'dev', type: 'DEVELOPMENT', extra: true },
      },
      {
        url: '/api/v1/services',
        payload: {
          projectId: PROJ_A_1,
          environmentId: ENV_A_PROD,
          name: 'Bad Repo',
          slug: 'bad-repo',
          repositoryUrl: 'javascript:alert(1)',
        },
      },
      {
        url: '/api/v1/services',
        payload: {
          projectId: PROJ_A_1,
          environmentId: ENV_A_PROD,
          name: 'Bad Ftp Repo',
          slug: 'bad-ftp-repo',
          repositoryUrl: 'FTP://files.example.com/repo',
        },
      },
      {
        url: '/api/v1/services',
        payload: {
          projectId: PROJ_A_1,
          environmentId: ENV_A_PROD,
          name: 'Extra Key',
          slug: 'extra-key',
          organizationId: ORG_B,
        },
      },
      {
        url: '/api/v1/services/dependencies',
        payload: {
          upstreamServiceId: SVC_A_1,
          downstreamServiceId: SVC_A_1, // self-dependency rejected by schema
        },
      },
      {
        url: '/api/v1/services/dependencies',
        payload: {
          upstreamServiceId: SVC_A_1,
          downstreamServiceId: SVC_A_3,
          dependencyType: 'FTP_INVALID',
        },
      },
    ];

    for (const req of badRequests) {
      const res = await app.inject({
        method: 'POST',
        url: req.url,
        headers: { authorization: 'Bearer token-org-a-owner' },
        payload: req.payload,
      });
      assert.equal(res.statusCode, 400, `Expected 400 for ${req.url}`);
    }

    assert.equal(dbMock.withTenantCalls.length, 0);
    assert.equal(dbMock.state.auditLogs.length, 0);
  } finally {
    await app.close();
  }
});

test('Duplicate conflicts return 409 and cross-tenant or mismatched parent references return 404/400 with zero audit writes', async () => {
  const { app, dbMock } = await createServicesTestApp();

  try {
    // 1. Duplicate conflicts -> 409
    const dupProject = await app.inject({
      method: 'POST',
      url: '/api/v1/services/projects',
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: { name: 'Duplicate', slug: 'core-platform' },
    });
    assert.equal(dupProject.statusCode, 409);

    const dupEnv = await app.inject({
      method: 'POST',
      url: `/api/v1/services/projects/${PROJ_A_1}/environments`,
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: { name: 'Prod Copy', slug: 'production', type: 'PRODUCTION' },
    });
    assert.equal(dupEnv.statusCode, 409);

    const dupService = await app.inject({
      method: 'POST',
      url: '/api/v1/services',
      headers: { authorization: 'Bearer token-org-a-service-owner' },
      payload: {
        projectId: PROJ_A_1,
        environmentId: ENV_A_PROD,
        name: 'Duplicate Gateway',
        slug: 'api-gateway',
      },
    });
    assert.equal(dupService.statusCode, 409);

    const dupDependency = await app.inject({
      method: 'POST',
      url: '/api/v1/services/dependencies',
      headers: { authorization: 'Bearer token-org-a-service-owner' },
      payload: {
        upstreamServiceId: SVC_A_1,
        downstreamServiceId: SVC_A_2,
      },
    });
    assert.equal(dupDependency.statusCode, 409);

    // 2. Cross-tenant references -> 404
    const crossTenantEnv = await app.inject({
      method: 'POST',
      url: `/api/v1/services/projects/${PROJ_B_1}/environments`,
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: { name: 'Hijack Env', slug: 'hijack-env', type: 'STAGING' },
    });
    assert.equal(crossTenantEnv.statusCode, 404);

    const crossTenantSvcProj = await app.inject({
      method: 'POST',
      url: '/api/v1/services',
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: {
        projectId: PROJ_B_1,
        environmentId: ENV_B_PROD,
        name: 'Hijack Svc',
        slug: 'hijack-svc',
      },
    });
    assert.equal(crossTenantSvcProj.statusCode, 404);

    const crossTenantSvcEnv = await app.inject({
      method: 'POST',
      url: '/api/v1/services',
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: {
        projectId: PROJ_A_1,
        environmentId: ENV_B_PROD,
        name: 'Hijack Svc 2',
        slug: 'hijack-svc-2',
      },
    });
    assert.equal(crossTenantSvcEnv.statusCode, 404);

    const crossTenantDep = await app.inject({
      method: 'POST',
      url: '/api/v1/services/dependencies',
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: {
        upstreamServiceId: SVC_A_1,
        downstreamServiceId: SVC_B_1,
      },
    });
    assert.equal(crossTenantDep.statusCode, 404);

    // 3. Same-tenant mismatched (projectId, environmentId) -> 400
    const mismatchedEnvProj = await app.inject({
      method: 'POST',
      url: '/api/v1/services',
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: {
        projectId: PROJ_A_1,
        environmentId: ENV_A_PROJ2_PROD,
        name: 'Mismatched Svc',
        slug: 'mismatched-svc',
      },
    });
    assert.equal(mismatchedEnvProj.statusCode, 400);

    // Zero audit logs committed on failed writes
    assert.equal(dbMock.state.auditLogs.length, 0);
  } finally {
    await app.close();
  }
});

test('Audit log failure rolls back the entire write transaction so no domain record persists', async () => {
  const { app, dbMock } = await createServicesTestApp();

  try {
    const initialProjectCount = dbMock.state.projects.length;
    const initialEnvCount = dbMock.state.environments.length;
    const initialServiceCount = dbMock.state.services.length;
    const initialDepCount = dbMock.state.dependencies.length;

    dbMock.setFailAuditLogInsert(true);

    const projRes = await app.inject({
      method: 'POST',
      url: '/api/v1/services/projects',
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: { name: 'Rollback Project', slug: 'rollback-project' },
    });
    assert.equal(projRes.statusCode, 500);

    const envRes = await app.inject({
      method: 'POST',
      url: `/api/v1/services/projects/${PROJ_A_1}/environments`,
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: { name: 'Rollback Env', slug: 'rollback-env', type: 'STAGING' },
    });
    assert.equal(envRes.statusCode, 500);

    const svcRes = await app.inject({
      method: 'POST',
      url: '/api/v1/services',
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: {
        projectId: PROJ_A_1,
        environmentId: ENV_A_PROD,
        name: 'Rollback Service',
        slug: 'rollback-service',
      },
    });
    assert.equal(svcRes.statusCode, 500);

    const depRes = await app.inject({
      method: 'POST',
      url: '/api/v1/services/dependencies',
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: {
        upstreamServiceId: SVC_A_1,
        downstreamServiceId: SVC_A_3,
      },
    });
    assert.equal(depRes.statusCode, 500);

    // Verify full transaction rollback: no domain records or audit logs persisted
    assert.equal(dbMock.state.projects.length, initialProjectCount);
    assert.equal(dbMock.state.environments.length, initialEnvCount);
    assert.equal(dbMock.state.services.length, initialServiceCount);
    assert.equal(dbMock.state.dependencies.length, initialDepCount);
    assert.equal(dbMock.state.auditLogs.length, 0);
  } finally {
    await app.close();
  }
});

test('PostgreSQL 23503 foreign-key and 23514 check-constraint errors map safely to 400 without leaking SQL details', async () => {
  const { app, dbMock } = await createServicesTestApp();

  try {
    dbMock.setInjectedInsertError(
      environments,
      createPgError(
        '23503',
        'insert on table "environments" violates foreign key constraint "environments_org_project_fk"',
      ),
    );
    const envFkRes = await app.inject({
      method: 'POST',
      url: `/api/v1/services/projects/${PROJ_A_1}/environments`,
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: { name: 'Race Env', slug: 'race-env', type: 'STAGING' },
    });
    assert.equal(envFkRes.statusCode, 400);
    assert.equal(
      String(envFkRes.json().message).includes('environments_org_project_fk'),
      false,
    );

    dbMock.setInjectedInsertError(
      services,
      createPgError(
        '23503',
        'insert on table "services" violates foreign key constraint "services_org_project_env_fk"',
      ),
    );
    const svcFkRes = await app.inject({
      method: 'POST',
      url: '/api/v1/services',
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: {
        projectId: PROJ_A_1,
        environmentId: ENV_A_PROD,
        name: 'Race Svc',
        slug: 'race-svc',
      },
    });
    assert.equal(svcFkRes.statusCode, 400);
    assert.equal(
      String(svcFkRes.json().message).includes('services_org_project_env_fk'),
      false,
    );

    dbMock.setInjectedInsertError(
      serviceDependencies,
      createPgError(
        '23503',
        'insert on table "service_dependencies" violates foreign key constraint "service_dependencies_org_upstream_fk"',
      ),
    );
    const depFkRes = await app.inject({
      method: 'POST',
      url: '/api/v1/services/dependencies',
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: {
        upstreamServiceId: SVC_A_1,
        downstreamServiceId: SVC_A_3,
      },
    });
    assert.equal(depFkRes.statusCode, 400);
    assert.equal(
      String(depFkRes.json().message).includes('service_dependencies_org_upstream_fk'),
      false,
    );

    dbMock.setInjectedInsertError(
      serviceDependencies,
      createPgError(
        '23514',
        'new row for relation "service_dependencies" violates check constraint "service_dependencies_no_self_loop"',
      ),
    );
    const depCheckRes = await app.inject({
      method: 'POST',
      url: '/api/v1/services/dependencies',
      headers: { authorization: 'Bearer token-org-a-owner' },
      payload: {
        upstreamServiceId: SVC_A_1,
        downstreamServiceId: SVC_A_3,
      },
    });
    assert.equal(depCheckRes.statusCode, 400);
    assert.equal(depCheckRes.json().message, 'A service cannot depend on itself');
    assert.equal(
      String(depCheckRes.json().message).includes('service_dependencies_no_self_loop'),
      false,
    );

    assert.equal(dbMock.state.auditLogs.length, 0);
  } finally {
    await app.close();
  }
});
