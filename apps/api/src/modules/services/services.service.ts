import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateEnvironmentInput,
  CreateProjectInput,
  CreateServiceDependencyInput,
  CreateServiceInput,
} from '@incidentiq/validation';
import { and, asc, eq, inArray, or, type SQL } from 'drizzle-orm';
import {
  DatabaseService,
  type TenantTransaction,
} from '../../database/database.service';
import {
  auditLogs,
  environments,
  projects,
  serviceDependencies,
  services,
} from '../../database/schema';
import type { AuthContext } from '../auth/auth.types';

export interface ServiceQueryFilters {
  projectId?: string;
  environmentId?: string;
}

export interface AuditRequestMetadata {
  ipAddress?: string;
  userAgent?: string;
}

export interface EnvironmentSummary {
  id: string;
  projectId: string;
  name: string;
  slug: string;
  type: string;
  createdAt: string;
}

export interface ProjectWithEnvironments {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  environments: EnvironmentSummary[];
}

export interface ServiceSummary {
  id: string;
  organizationId: string;
  projectId: string;
  environmentId: string;
  name: string;
  slug: string;
  description: string | null;
  healthStatus: string;
  tier: number;
  repositoryUrl: string | null;
  environment: string | null;
  environmentName: string | null;
  upstreamDependencies: string[];
  downstreamDependencies: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ServiceDependencyRecord {
  id: string;
  organizationId: string;
  upstreamServiceId: string;
  downstreamServiceId: string;
  dependencyType: string;
  isCritical: boolean;
  createdAt: string;
}

export interface TopologyNode {
  id: string;
  slug: string;
  label: string;
  status: string;
  tier: number;
  projectId: string;
  environmentId: string;
}

export interface TopologyEdge {
  id: string;
  source: string;
  target: string;
  dependencyType: string;
  isCritical: boolean;
}

export interface ServiceTopologyGraph {
  nodes: TopologyNode[];
  edges: TopologyEdge[];
}

interface ServiceJoinRow {
  id: string;
  organizationId: string;
  projectId: string;
  environmentId: string;
  name: string;
  slug: string;
  description: string | null;
  healthStatus: string;
  tier: number;
  repositoryUrl: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  environmentType: string | null;
  environmentName: string | null;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function getPgErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') {
    return undefined;
  }
  const candidate = error as { code?: unknown; cause?: { code?: unknown } };
  const code = candidate.code ?? candidate.cause?.code;
  return typeof code === 'string' ? code : undefined;
}

function mapWriteConstraintError(
  error: unknown,
  messages: {
    conflict: string;
    invalidRelation: string;
    checkFailed?: string;
  },
): never {
  if (error instanceof HttpException) {
    throw error;
  }
  const pgCode = getPgErrorCode(error);
  if (pgCode === '23505') {
    throw new ConflictException(messages.conflict);
  }
  if (pgCode === '23503' || pgCode === '22P02') {
    throw new BadRequestException(messages.invalidRelation);
  }
  if (pgCode === '23514') {
    throw new BadRequestException(
      messages.checkFailed ?? messages.invalidRelation,
    );
  }
  throw error;
}

function buildServiceConditions(
  organizationId: string,
  filters: ServiceQueryFilters,
): SQL[] {
  const conditions: SQL[] = [eq(services.organizationId, organizationId)];
  if (filters.projectId) {
    conditions.push(eq(services.projectId, filters.projectId));
  }
  if (filters.environmentId) {
    conditions.push(eq(services.environmentId, filters.environmentId));
  }
  return conditions;
}

function mapEnvironmentSummary(env: {
  id: string;
  projectId: string;
  name: string;
  slug: string;
  type: string;
  createdAt: Date | string;
}): EnvironmentSummary {
  return {
    id: env.id,
    projectId: env.projectId,
    name: env.name,
    slug: env.slug,
    type: env.type,
    createdAt: toIsoString(env.createdAt),
  };
}

function mapServiceRow(
  row: ServiceJoinRow,
  upstreamDependencies: string[],
  downstreamDependencies: string[],
): ServiceSummary {
  return {
    id: row.id,
    organizationId: row.organizationId,
    projectId: row.projectId,
    environmentId: row.environmentId,
    name: row.name,
    slug: row.slug,
    description: row.description,
    healthStatus: row.healthStatus,
    tier: row.tier,
    repositoryUrl: row.repositoryUrl,
    environment: row.environmentType ?? null,
    environmentName: row.environmentName ?? null,
    upstreamDependencies,
    downstreamDependencies,
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

async function insertAuditLog(
  tx: TenantTransaction,
  auth: AuthContext,
  entry: {
    action: string;
    resourceType: string;
    resourceId: string;
    details: Record<string, unknown>;
  },
  auditMeta: AuditRequestMetadata = {},
): Promise<void> {
  await tx.insert(auditLogs).values({
    organizationId: auth.organizationId,
    userId: auth.userId,
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId,
    details: entry.details,
    ipAddress: auditMeta.ipAddress?.slice(0, 45) ?? null,
    userAgent: auditMeta.userAgent?.slice(0, 512) ?? null,
  });
}

@Injectable()
export class ServicesService {
  constructor(private readonly databaseService: DatabaseService) {}

  async createProject(
    auth: AuthContext,
    input: CreateProjectInput,
    auditMeta: AuditRequestMetadata = {},
  ): Promise<ProjectWithEnvironments> {
    return this.databaseService.withTenant(auth.organizationId, async (tx) => {
      let created:
        | {
            id: string;
            organizationId: string;
            name: string;
            slug: string;
            description: string | null;
            createdAt: Date | string;
            updatedAt: Date | string;
          }
        | undefined;

      try {
        [created] = await tx
          .insert(projects)
          .values({
            organizationId: auth.organizationId,
            name: input.name,
            slug: input.slug,
            description: input.description ?? null,
          })
          .returning({
            id: projects.id,
            organizationId: projects.organizationId,
            name: projects.name,
            slug: projects.slug,
            description: projects.description,
            createdAt: projects.createdAt,
            updatedAt: projects.updatedAt,
          });
      } catch (error) {
        mapWriteConstraintError(error, {
          conflict: 'A project with this slug already exists in the organization',
          invalidRelation: 'Invalid project payload',
        });
      }

      if (!created) {
        throw new BadRequestException('Failed to create project');
      }

      await insertAuditLog(
        tx,
        auth,
        {
          action: 'PROJECT_CREATED',
          resourceType: 'PROJECT',
          resourceId: created.id,
          details: {
            name: created.name,
            slug: created.slug,
          },
        },
        auditMeta,
      );

      return {
        id: created.id,
        organizationId: created.organizationId,
        name: created.name,
        slug: created.slug,
        description: created.description,
        createdAt: toIsoString(created.createdAt),
        updatedAt: toIsoString(created.updatedAt),
        environments: [],
      };
    });
  }

  async createEnvironment(
    auth: AuthContext,
    projectId: string,
    input: CreateEnvironmentInput,
    auditMeta: AuditRequestMetadata = {},
  ): Promise<EnvironmentSummary> {
    return this.databaseService.withTenant(auth.organizationId, async (tx) => {
      const [project] = await tx
        .select({ id: projects.id })
        .from(projects)
        .where(
          and(
            eq(projects.organizationId, auth.organizationId),
            eq(projects.id, projectId),
          ),
        );

      if (!project) {
        throw new NotFoundException(`Project ${projectId} not found`);
      }

      let created:
        | {
            id: string;
            projectId: string;
            name: string;
            slug: string;
            type: string;
            createdAt: Date | string;
          }
        | undefined;

      try {
        [created] = await tx
          .insert(environments)
          .values({
            organizationId: auth.organizationId,
            projectId,
            name: input.name,
            slug: input.slug,
            type: input.type,
          })
          .returning({
            id: environments.id,
            projectId: environments.projectId,
            name: environments.name,
            slug: environments.slug,
            type: environments.type,
            createdAt: environments.createdAt,
          });
      } catch (error) {
        mapWriteConstraintError(error, {
          conflict:
            'An environment with this slug already exists in the project',
          invalidRelation: 'Invalid project reference for environment',
        });
      }

      if (!created) {
        throw new BadRequestException('Failed to create environment');
      }

      await insertAuditLog(
        tx,
        auth,
        {
          action: 'ENVIRONMENT_CREATED',
          resourceType: 'ENVIRONMENT',
          resourceId: created.id,
          details: {
            projectId: created.projectId,
            name: created.name,
            slug: created.slug,
            type: created.type,
          },
        },
        auditMeta,
      );

      return mapEnvironmentSummary(created);
    });
  }

  async createService(
    auth: AuthContext,
    input: CreateServiceInput,
    auditMeta: AuditRequestMetadata = {},
  ): Promise<ServiceSummary> {
    return this.databaseService.withTenant(auth.organizationId, async (tx) => {
      const [project] = await tx
        .select({ id: projects.id })
        .from(projects)
        .where(
          and(
            eq(projects.organizationId, auth.organizationId),
            eq(projects.id, input.projectId),
          ),
        );

      if (!project) {
        throw new NotFoundException(`Project ${input.projectId} not found`);
      }

      const [env] = await tx
        .select({
          id: environments.id,
          projectId: environments.projectId,
          name: environments.name,
          type: environments.type,
        })
        .from(environments)
        .where(
          and(
            eq(environments.organizationId, auth.organizationId),
            eq(environments.id, input.environmentId),
          ),
        );

      if (!env) {
        throw new NotFoundException(
          `Environment ${input.environmentId} not found`,
        );
      }

      if (env.projectId !== input.projectId) {
        throw new BadRequestException(
          'Environment does not belong to the specified project',
        );
      }

      let created:
        | {
            id: string;
            organizationId: string;
            projectId: string;
            environmentId: string;
            name: string;
            slug: string;
            description: string | null;
            healthStatus: string;
            tier: number;
            repositoryUrl: string | null;
            createdAt: Date | string;
            updatedAt: Date | string;
          }
        | undefined;

      try {
        [created] = await tx
          .insert(services)
          .values({
            organizationId: auth.organizationId,
            projectId: input.projectId,
            environmentId: input.environmentId,
            name: input.name,
            slug: input.slug,
            description: input.description ?? null,
            tier: input.tier,
            repositoryUrl: input.repositoryUrl ?? null,
          })
          .returning({
            id: services.id,
            organizationId: services.organizationId,
            projectId: services.projectId,
            environmentId: services.environmentId,
            name: services.name,
            slug: services.slug,
            description: services.description,
            healthStatus: services.healthStatus,
            tier: services.tier,
            repositoryUrl: services.repositoryUrl,
            createdAt: services.createdAt,
            updatedAt: services.updatedAt,
          });
      } catch (error) {
        mapWriteConstraintError(error, {
          conflict:
            'A service with this slug already exists in the environment',
          invalidRelation:
            'Invalid project or environment hierarchy for service',
        });
      }

      if (!created) {
        throw new BadRequestException('Failed to create service');
      }

      await insertAuditLog(
        tx,
        auth,
        {
          action: 'SERVICE_CREATED',
          resourceType: 'SERVICE',
          resourceId: created.id,
          details: {
            projectId: created.projectId,
            environmentId: created.environmentId,
            name: created.name,
            slug: created.slug,
            tier: created.tier,
          },
        },
        auditMeta,
      );

      return mapServiceRow(
        {
          ...created,
          environmentType: env.type,
          environmentName: env.name,
        },
        [],
        [],
      );
    });
  }

  async createDependency(
    auth: AuthContext,
    input: CreateServiceDependencyInput,
    auditMeta: AuditRequestMetadata = {},
  ): Promise<ServiceDependencyRecord> {
    if (input.upstreamServiceId === input.downstreamServiceId) {
      throw new BadRequestException('A service cannot depend on itself');
    }

    return this.databaseService.withTenant(auth.organizationId, async (tx) => {
      const targetServices = await tx
        .select({ id: services.id })
        .from(services)
        .where(
          and(
            eq(services.organizationId, auth.organizationId),
            inArray(services.id, [
              input.upstreamServiceId,
              input.downstreamServiceId,
            ]),
          ),
        );

      const foundIds = new Set(targetServices.map((row) => row.id));
      if (!foundIds.has(input.upstreamServiceId)) {
        throw new NotFoundException(
          `Service ${input.upstreamServiceId} not found`,
        );
      }
      if (!foundIds.has(input.downstreamServiceId)) {
        throw new NotFoundException(
          `Service ${input.downstreamServiceId} not found`,
        );
      }

      let created:
        | {
            id: string;
            organizationId: string;
            upstreamServiceId: string;
            downstreamServiceId: string;
            dependencyType: string;
            isCritical: boolean;
            createdAt: Date | string;
          }
        | undefined;

      try {
        [created] = await tx
          .insert(serviceDependencies)
          .values({
            organizationId: auth.organizationId,
            upstreamServiceId: input.upstreamServiceId,
            downstreamServiceId: input.downstreamServiceId,
            dependencyType: input.dependencyType,
            isCritical: input.isCritical,
          })
          .returning({
            id: serviceDependencies.id,
            organizationId: serviceDependencies.organizationId,
            upstreamServiceId: serviceDependencies.upstreamServiceId,
            downstreamServiceId: serviceDependencies.downstreamServiceId,
            dependencyType: serviceDependencies.dependencyType,
            isCritical: serviceDependencies.isCritical,
            createdAt: serviceDependencies.createdAt,
          });
      } catch (error) {
        mapWriteConstraintError(error, {
          conflict: 'This service dependency edge already exists',
          invalidRelation: 'Invalid upstream or downstream service reference',
          checkFailed: 'A service cannot depend on itself',
        });
      }

      if (!created) {
        throw new BadRequestException('Failed to create service dependency');
      }

      await insertAuditLog(
        tx,
        auth,
        {
          action: 'SERVICE_DEPENDENCY_CREATED',
          resourceType: 'SERVICE_DEPENDENCY',
          resourceId: created.id,
          details: {
            upstreamServiceId: created.upstreamServiceId,
            downstreamServiceId: created.downstreamServiceId,
            dependencyType: created.dependencyType,
            isCritical: created.isCritical,
          },
        },
        auditMeta,
      );

      return {
        id: created.id,
        organizationId: created.organizationId,
        upstreamServiceId: created.upstreamServiceId,
        downstreamServiceId: created.downstreamServiceId,
        dependencyType: created.dependencyType,
        isCritical: created.isCritical,
        createdAt: toIsoString(created.createdAt),
      };
    });
  }

  async findAll(
    organizationId: string,
    filters: ServiceQueryFilters = {},
  ): Promise<ServiceSummary[]> {
    return this.databaseService.withTenant(organizationId, async (tx) => {
      const conditions = buildServiceConditions(organizationId, filters);

      const serviceRows = await tx
        .select({
          id: services.id,
          organizationId: services.organizationId,
          projectId: services.projectId,
          environmentId: services.environmentId,
          name: services.name,
          slug: services.slug,
          description: services.description,
          healthStatus: services.healthStatus,
          tier: services.tier,
          repositoryUrl: services.repositoryUrl,
          createdAt: services.createdAt,
          updatedAt: services.updatedAt,
          environmentType: environments.type,
          environmentName: environments.name,
        })
        .from(services)
        .leftJoin(
          environments,
          and(
            eq(environments.id, services.environmentId),
            eq(environments.organizationId, organizationId),
          ),
        )
        .where(and(...conditions))
        .orderBy(asc(services.tier), asc(services.name));

      if (serviceRows.length === 0) {
        return [];
      }

      const serviceIds = serviceRows.map((row) => row.id);
      const serviceIdSet = new Set(serviceIds);
      const depRows = await tx
        .select({
          upstreamServiceId: serviceDependencies.upstreamServiceId,
          downstreamServiceId: serviceDependencies.downstreamServiceId,
        })
        .from(serviceDependencies)
        .where(
          and(
            eq(serviceDependencies.organizationId, organizationId),
            inArray(serviceDependencies.upstreamServiceId, serviceIds),
            inArray(serviceDependencies.downstreamServiceId, serviceIds),
          ),
        );

      const upstreamMap = new Map<string, string[]>();
      const downstreamMap = new Map<string, string[]>();

      for (const dep of depRows) {
        if (
          !serviceIdSet.has(dep.upstreamServiceId) ||
          !serviceIdSet.has(dep.downstreamServiceId)
        ) {
          continue;
        }

        const downstream = downstreamMap.get(dep.upstreamServiceId) ?? [];
        downstream.push(dep.downstreamServiceId);
        downstreamMap.set(dep.upstreamServiceId, downstream);

        const upstream = upstreamMap.get(dep.downstreamServiceId) ?? [];
        upstream.push(dep.upstreamServiceId);
        upstreamMap.set(dep.downstreamServiceId, upstream);
      }

      return serviceRows.map((row) =>
        mapServiceRow(
          row,
          upstreamMap.get(row.id) ?? [],
          downstreamMap.get(row.id) ?? [],
        ),
      );
    });
  }

  async getTopology(
    organizationId: string,
    filters: ServiceQueryFilters = {},
  ): Promise<ServiceTopologyGraph> {
    return this.databaseService.withTenant(organizationId, async (tx) => {
      const conditions = buildServiceConditions(organizationId, filters);

      const serviceRows = await tx
        .select({
          id: services.id,
          slug: services.slug,
          name: services.name,
          healthStatus: services.healthStatus,
          tier: services.tier,
          projectId: services.projectId,
          environmentId: services.environmentId,
        })
        .from(services)
        .where(and(...conditions))
        .orderBy(asc(services.tier), asc(services.name));

      if (serviceRows.length === 0) {
        return { nodes: [], edges: [] };
      }

      const serviceIdSet = new Set(serviceRows.map((row) => row.id));
      const serviceIds = serviceRows.map((row) => row.id);

      const depRows = await tx
        .select({
          id: serviceDependencies.id,
          upstreamServiceId: serviceDependencies.upstreamServiceId,
          downstreamServiceId: serviceDependencies.downstreamServiceId,
          dependencyType: serviceDependencies.dependencyType,
          isCritical: serviceDependencies.isCritical,
        })
        .from(serviceDependencies)
        .where(
          and(
            eq(serviceDependencies.organizationId, organizationId),
            inArray(serviceDependencies.upstreamServiceId, serviceIds),
            inArray(serviceDependencies.downstreamServiceId, serviceIds),
          ),
        );

      return {
        nodes: serviceRows.map((row) => ({
          id: row.id,
          slug: row.slug,
          label: row.name,
          status: row.healthStatus,
          tier: row.tier,
          projectId: row.projectId,
          environmentId: row.environmentId,
        })),
        edges: depRows
          .filter(
            (dep) =>
              serviceIdSet.has(dep.upstreamServiceId) &&
              serviceIdSet.has(dep.downstreamServiceId),
          )
          .map((dep) => ({
            id: dep.id,
            source: dep.upstreamServiceId,
            target: dep.downstreamServiceId,
            dependencyType: dep.dependencyType,
            isCritical: dep.isCritical,
          })),
      };
    });
  }

  async findOne(
    organizationId: string,
    id: string,
  ): Promise<ServiceSummary> {
    return this.databaseService.withTenant(organizationId, async (tx) => {
      const [row] = await tx
        .select({
          id: services.id,
          organizationId: services.organizationId,
          projectId: services.projectId,
          environmentId: services.environmentId,
          name: services.name,
          slug: services.slug,
          description: services.description,
          healthStatus: services.healthStatus,
          tier: services.tier,
          repositoryUrl: services.repositoryUrl,
          createdAt: services.createdAt,
          updatedAt: services.updatedAt,
          environmentType: environments.type,
          environmentName: environments.name,
        })
        .from(services)
        .leftJoin(
          environments,
          and(
            eq(environments.id, services.environmentId),
            eq(environments.organizationId, organizationId),
          ),
        )
        .where(
          and(
            eq(services.organizationId, organizationId),
            eq(services.id, id),
          ),
        );

      if (!row) {
        throw new NotFoundException(`Service ${id} not found`);
      }

      const depRows = await tx
        .select({
          upstreamServiceId: serviceDependencies.upstreamServiceId,
          downstreamServiceId: serviceDependencies.downstreamServiceId,
        })
        .from(serviceDependencies)
        .where(
          and(
            eq(serviceDependencies.organizationId, organizationId),
            or(
              eq(serviceDependencies.upstreamServiceId, id),
              eq(serviceDependencies.downstreamServiceId, id),
            ),
          ),
        );

      return mapServiceRow(
        row,
        depRows
          .filter((d) => d.downstreamServiceId === id)
          .map((d) => d.upstreamServiceId),
        depRows
          .filter((d) => d.upstreamServiceId === id)
          .map((d) => d.downstreamServiceId),
      );
    });
  }

  async findProjects(
    organizationId: string,
  ): Promise<ProjectWithEnvironments[]> {
    return this.databaseService.withTenant(organizationId, async (tx) => {
      const projectRows = await tx
        .select({
          id: projects.id,
          organizationId: projects.organizationId,
          name: projects.name,
          slug: projects.slug,
          description: projects.description,
          createdAt: projects.createdAt,
          updatedAt: projects.updatedAt,
        })
        .from(projects)
        .where(eq(projects.organizationId, organizationId))
        .orderBy(asc(projects.name));

      if (projectRows.length === 0) {
        return [];
      }

      const envRows = await tx
        .select({
          id: environments.id,
          projectId: environments.projectId,
          name: environments.name,
          slug: environments.slug,
          type: environments.type,
          createdAt: environments.createdAt,
        })
        .from(environments)
        .where(eq(environments.organizationId, organizationId))
        .orderBy(asc(environments.name));

      const envsByProject = new Map<string, EnvironmentSummary[]>();
      for (const env of envRows) {
        const list = envsByProject.get(env.projectId) ?? [];
        list.push(mapEnvironmentSummary(env));
        envsByProject.set(env.projectId, list);
      }

      return projectRows.map((project) => ({
        id: project.id,
        organizationId: project.organizationId,
        name: project.name,
        slug: project.slug,
        description: project.description,
        createdAt: toIsoString(project.createdAt),
        updatedAt: toIsoString(project.updatedAt),
        environments: envsByProject.get(project.id) ?? [],
      }));
    });
  }

  async findEnvironments(
    organizationId: string,
    projectId?: string,
  ): Promise<EnvironmentSummary[]> {
    return this.databaseService.withTenant(organizationId, async (tx) => {
      if (projectId) {
        const [project] = await tx
          .select({ id: projects.id })
          .from(projects)
          .where(
            and(
              eq(projects.organizationId, organizationId),
              eq(projects.id, projectId),
            ),
          );

        if (!project) {
          throw new NotFoundException(`Project ${projectId} not found`);
        }
      }

      const conditions = [eq(environments.organizationId, organizationId)];
      if (projectId) {
        conditions.push(eq(environments.projectId, projectId));
      }

      const envRows = await tx
        .select({
          id: environments.id,
          projectId: environments.projectId,
          name: environments.name,
          slug: environments.slug,
          type: environments.type,
          createdAt: environments.createdAt,
        })
        .from(environments)
        .where(and(...conditions))
        .orderBy(asc(environments.name));

      return envRows.map(mapEnvironmentSummary);
    });
  }
}
