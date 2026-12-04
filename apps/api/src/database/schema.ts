import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  integer,
  jsonb,
  real,
  primaryKey,
  unique,
  foreignKey,
  check,
  index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// 1. Users Table (Global identity)
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  fullName: varchar('full_name', { length: 255 }).notNull(),
  isEmailVerified: boolean('is_email_verified').default(false).notNull(),
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 2. Organizations Table (Tenant root)
export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 255 }).notNull().unique(),
  plan: varchar('plan', { length: 50 }).default('FREE').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 3. Organization Memberships Table (Hybrid global login lookup + tenant membership)
export const organizationMembers = pgTable(
  'organization_members',
  {
    organizationId: uuid('organization_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    role: varchar('role', { length: 50 }).default('SRE_RESPONDER').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.organizationId, table.userId] }),
    index('organization_members_user_id_idx').on(table.userId),
  ],
);

// 4. Projects Table (Tenant-owned)
export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    description: text('description'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    unique('projects_organization_id_id_unique').on(
      table.organizationId,
      table.id,
    ),
    unique('projects_organization_id_slug_unique').on(
      table.organizationId,
      table.slug,
    ),
    index('projects_organization_id_idx').on(table.organizationId),
  ],
);

// 5. Environments Table (Tenant-owned child of projects)
export const environments = pgTable(
  'environments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    projectId: uuid('project_id')
      .references(() => projects.id, { onDelete: 'cascade' })
      .notNull(),
    name: varchar('name', { length: 100 }).notNull(),
    slug: varchar('slug', { length: 100 }).notNull(),
    type: varchar('type', { length: 50 }).notNull(), // DEVELOPMENT, STAGING, PRODUCTION
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    unique('environments_org_project_id_unique').on(
      table.organizationId,
      table.projectId,
      table.id,
    ),
    unique('environments_project_id_slug_unique').on(
      table.projectId,
      table.slug,
    ),
    foreignKey({
      name: 'environments_org_project_fk',
      columns: [table.organizationId, table.projectId],
      foreignColumns: [projects.organizationId, projects.id],
    }).onDelete('cascade'),
    index('environments_org_project_idx').on(
      table.organizationId,
      table.projectId,
    ),
  ],
);

// 6. Services Catalog Table (Tenant-owned; enforces project + environment hierarchy)
export const services = pgTable(
  'services',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    projectId: uuid('project_id')
      .references(() => projects.id, { onDelete: 'cascade' })
      .notNull(),
    environmentId: uuid('environment_id')
      .references(() => environments.id, { onDelete: 'cascade' })
      .notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    description: text('description'),
    healthStatus: varchar('health_status', { length: 50 })
      .default('HEALTHY')
      .notNull(),
    tier: integer('tier').default(2).notNull(),
    repositoryUrl: text('repository_url'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    unique('services_organization_id_id_unique').on(
      table.organizationId,
      table.id,
    ),
    unique('services_environment_id_slug_unique').on(
      table.environmentId,
      table.slug,
    ),
    foreignKey({
      name: 'services_org_project_fk',
      columns: [table.organizationId, table.projectId],
      foreignColumns: [projects.organizationId, projects.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'services_org_project_env_fk',
      columns: [table.organizationId, table.projectId, table.environmentId],
      foreignColumns: [
        environments.organizationId,
        environments.projectId,
        environments.id,
      ],
    }).onDelete('cascade'),
    index('services_org_proj_env_health_idx').on(
      table.organizationId,
      table.projectId,
      table.environmentId,
      table.healthStatus,
    ),
  ],
);

// 7. Service Dependencies Table (Tenant-owned; enforces same-org upstream & downstream)
export const serviceDependencies = pgTable(
  'service_dependencies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    upstreamServiceId: uuid('upstream_service_id')
      .references(() => services.id, { onDelete: 'cascade' })
      .notNull(),
    downstreamServiceId: uuid('downstream_service_id')
      .references(() => services.id, { onDelete: 'cascade' })
      .notNull(),
    dependencyType: varchar('dependency_type', { length: 50 })
      .default('SYNCHRONOUS_HTTP')
      .notNull(),
    isCritical: boolean('is_critical').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    unique('service_dependencies_upstream_downstream_unique').on(
      table.upstreamServiceId,
      table.downstreamServiceId,
    ),
    check(
      'service_dependencies_no_self_loop',
      sql`${table.upstreamServiceId} <> ${table.downstreamServiceId}`,
    ),
    foreignKey({
      name: 'service_dependencies_org_upstream_fk',
      columns: [table.organizationId, table.upstreamServiceId],
      foreignColumns: [services.organizationId, services.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'service_dependencies_org_downstream_fk',
      columns: [table.organizationId, table.downstreamServiceId],
      foreignColumns: [services.organizationId, services.id],
    }).onDelete('cascade'),
    index('service_dependencies_org_upstream_idx').on(
      table.organizationId,
      table.upstreamServiceId,
    ),
    index('service_dependencies_org_downstream_idx').on(
      table.organizationId,
      table.downstreamServiceId,
    ),
  ],
);

// 8. Alert Rules Table (Tenant-owned)
export const alertRules = pgTable(
  'alert_rules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    serviceId: uuid('service_id')
      .references(() => services.id, { onDelete: 'cascade' })
      .notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    conditionType: varchar('condition_type', { length: 50 }).notNull(), // THRESHOLD, ANOMALY
    metricName: varchar('metric_name', { length: 255 }).notNull(),
    thresholdValue: real('threshold_value').notNull(),
    comparisonOperator: varchar('comparison_operator', { length: 10 }).notNull(),
    evaluationWindowSeconds: integer('evaluation_window_seconds')
      .default(300)
      .notNull(),
    severity: varchar('severity', { length: 20 }).default('HIGH').notNull(),
    isEnabled: boolean('is_enabled').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: 'alert_rules_org_service_fk',
      columns: [table.organizationId, table.serviceId],
      foreignColumns: [services.organizationId, services.id],
    }).onDelete('cascade'),
    index('alert_rules_org_service_enabled_idx').on(
      table.organizationId,
      table.serviceId,
      table.isEnabled,
    ),
  ],
);

// 9. Incidents Table (Tenant-owned)
// Note: affectedServiceIds remains jsonb in 4B and is not covered by relational FKs until normalized in 4D.
export const incidents = pgTable(
  'incidents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    incidentNumber: integer('incident_number').notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    summary: text('summary'),
    severity: varchar('severity', { length: 10 }).default('P1').notNull(), // P0, P1, P2, P3
    status: varchar('status', { length: 50 }).default('DETECTED').notNull(),
    leadResponderId: uuid('lead_responder_id').references(() => users.id),
    primaryServiceId: uuid('primary_service_id').references(() => services.id),
    affectedServiceIds: jsonb('affected_service_ids')
      .$type<string[]>()
      .default([])
      .notNull(),
    detectedAt: timestamp('detected_at').defaultNow().notNull(),
    acknowledgedAt: timestamp('acknowledged_at'),
    mitigatedAt: timestamp('mitigated_at'),
    resolvedAt: timestamp('resolved_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    unique('incidents_organization_id_id_unique').on(
      table.organizationId,
      table.id,
    ),
    unique('incidents_organization_id_incident_number_unique').on(
      table.organizationId,
      table.incidentNumber,
    ),
    foreignKey({
      name: 'incidents_org_primary_service_fk',
      columns: [table.organizationId, table.primaryServiceId],
      foreignColumns: [services.organizationId, services.id],
    }).onDelete('no action'),
    index('incidents_org_status_sev_detected_idx').on(
      table.organizationId,
      table.status,
      table.severity,
      table.detectedAt,
    ),
  ],
);

// 10. Incident Timeline Events Table (Tenant-owned child of incidents)
export const incidentEvents = pgTable(
  'incident_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    incidentId: uuid('incident_id')
      .references(() => incidents.id, { onDelete: 'cascade' })
      .notNull(),
    actorType: varchar('actor_type', { length: 50 }).notNull(), // USER, AI_AGENT, SYSTEM
    actorId: varchar('actor_id', { length: 255 }),
    eventType: varchar('event_type', { length: 100 }).notNull(),
    message: text('message').notNull(),
    metadata: jsonb('metadata').default({}),
    timestamp: timestamp('timestamp').defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: 'incident_events_org_incident_fk',
      columns: [table.organizationId, table.incidentId],
      foreignColumns: [incidents.organizationId, incidents.id],
    }).onDelete('cascade'),
    index('incident_events_org_incident_ts_idx').on(
      table.organizationId,
      table.incidentId,
      table.timestamp,
    ),
  ],
);

// 11. AI Root Cause Analysis (RCA) Runs Table (Tenant-owned child of incidents)
export const rcaRuns = pgTable(
  'rca_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    incidentId: uuid('incident_id')
      .references(() => incidents.id, { onDelete: 'cascade' })
      .notNull(),
    status: varchar('status', { length: 50 }).default('PENDING').notNull(),
    modelUsed: varchar('model_used', { length: 100 }).notNull(),
    promptVersion: varchar('prompt_version', { length: 50 }).notNull(),
    findings: jsonb('findings').default([]).notNull(),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [
    unique('rca_runs_org_incident_id_unique').on(
      table.organizationId,
      table.incidentId,
      table.id,
    ),
    foreignKey({
      name: 'rca_runs_org_incident_fk',
      columns: [table.organizationId, table.incidentId],
      foreignColumns: [incidents.organizationId, incidents.id],
    }).onDelete('cascade'),
    index('rca_runs_org_incident_started_idx').on(
      table.organizationId,
      table.incidentId,
      table.startedAt,
    ),
  ],
);

// 12. Remediation Actions Table (Tenant-owned; enforces incident + same-incident rca_run)
export const remediationActions = pgTable(
  'remediation_actions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    incidentId: uuid('incident_id')
      .references(() => incidents.id, { onDelete: 'cascade' })
      .notNull(),
    rcaRunId: uuid('rca_run_id').references(() => rcaRuns.id),
    title: varchar('title', { length: 255 }).notNull(),
    description: text('description').notNull(),
    actionType: varchar('action_type', { length: 100 }).notNull(),
    parameters: jsonb('parameters').default({}).notNull(),
    riskLevel: varchar('risk_level', { length: 50 }).default('HIGH').notNull(),
    requiresApproval: boolean('requires_approval').default(true).notNull(),
    approvalStatus: varchar('approval_status', { length: 50 })
      .default('PENDING')
      .notNull(),
    approverId: uuid('approver_id').references(() => users.id),
    approvalComment: text('approval_comment'),
    estimatedCostUsd: real('estimated_cost_usd'),
    recoveryVerified: boolean('recovery_verified').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: 'remediation_actions_org_incident_fk',
      columns: [table.organizationId, table.incidentId],
      foreignColumns: [incidents.organizationId, incidents.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'remediation_actions_org_incident_rca_run_fk',
      columns: [table.organizationId, table.incidentId, table.rcaRunId],
      foreignColumns: [rcaRuns.organizationId, rcaRuns.incidentId, rcaRuns.id],
    }).onDelete('no action'),
    index('remediation_actions_org_incident_status_idx').on(
      table.organizationId,
      table.incidentId,
      table.approvalStatus,
    ),
  ],
);

// 13. Audit Logs Table (Tenant-owned, append-only for runtime role)
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id').references(() => users.id),
    action: varchar('action', { length: 100 }).notNull(),
    resourceType: varchar('resource_type', { length: 100 }).notNull(),
    resourceId: varchar('resource_id', { length: 255 }).notNull(),
    details: jsonb('details').default({}),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('audit_logs_org_created_idx').on(
      table.organizationId,
      table.createdAt,
    ),
    index('audit_logs_org_resource_idx').on(
      table.organizationId,
      table.resourceType,
      table.resourceId,
    ),
  ],
);
