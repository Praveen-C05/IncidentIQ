import { z } from 'zod';

// Authentication Schemas
export const registerSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address')
    .max(255, 'Email must not exceed 255 characters'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must not exceed 128 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(255, 'Full name must not exceed 255 characters'),
  organizationName: z
    .string()
    .trim()
    .min(2, 'Organization name must be at least 2 characters')
    .max(255, 'Organization name must not exceed 255 characters'),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address')
    .max(255, 'Email must not exceed 255 characters'),
  password: z
    .string()
    .min(1, 'Password is required')
    .max(128, 'Password must not exceed 128 characters'),
  organizationId: z.string().uuid('Organization ID must be a valid UUID').optional(),
});

// Organization & Project Schemas
export const createProjectSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Project name is required')
      .max(255, 'Project name must not exceed 255 characters'),
    slug: z
      .string()
      .trim()
      .min(2, 'Slug must be at least 2 characters')
      .max(255, 'Slug must not exceed 255 characters')
      .regex(/^[a-z0-9-]+$/, 'Slug must be alphanumeric lowercase with hyphens'),
    description: z.string().trim().max(2000).optional(),
  })
  .strict();

export const createEnvironmentSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Environment name is required')
      .max(100, 'Environment name must not exceed 100 characters'),
    slug: z
      .string()
      .trim()
      .min(2, 'Slug must be at least 2 characters')
      .max(100, 'Slug must not exceed 100 characters')
      .regex(/^[a-z0-9-]+$/, 'Slug must be alphanumeric lowercase with hyphens'),
    type: z.enum(['DEVELOPMENT', 'STAGING', 'PRODUCTION']),
  })
  .strict();

// Service Catalog Schemas
export const createServiceSchema = z
  .object({
    projectId: z.string().uuid(),
    environmentId: z.string().uuid(),
    name: z
      .string()
      .trim()
      .min(2, 'Service name is required')
      .max(255, 'Service name must not exceed 255 characters'),
    slug: z
      .string()
      .trim()
      .min(2, 'Slug must be at least 2 characters')
      .max(255, 'Slug must not exceed 255 characters')
      .regex(/^[a-z0-9-]+$/, 'Slug must be alphanumeric lowercase with hyphens'),
    description: z.string().trim().max(2000).optional(),
    tier: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2),
    repositoryUrl: z
      .string()
      .trim()
      .url('Repository URL must be a valid URL')
      .max(2048)
      .refine(
        (url) => {
          try {
            const protocol = new URL(url).protocol.toLowerCase();
            return protocol === 'https:' || protocol === 'http:';
          } catch {
            return false;
          }
        },
        {
          message: 'Repository URL must use http or https',
        },
      )
      .optional(),
  })
  .strict();

export const createServiceDependencySchema = z
  .object({
    upstreamServiceId: z.string().uuid(),
    downstreamServiceId: z.string().uuid(),
    dependencyType: z
      .enum(['SYNCHRONOUS_HTTP', 'GRPC', 'MESSAGE_QUEUE', 'DATABASE'])
      .default('SYNCHRONOUS_HTTP'),
    isCritical: z.boolean().default(true),
  })
  .strict()
  .refine((data) => data.upstreamServiceId !== data.downstreamServiceId, {
    message: 'A service cannot depend on itself',
    path: ['downstreamServiceId'],
  });

// Telemetry Ingestion Schemas
export const telemetryIngestSchema = z.object({
  sourceId: z.string().min(1),
  serviceSlug: z.string().min(1),
  environment: z.enum(['development', 'staging', 'production']),
  timestamp: z.string().datetime().optional(),
  type: z.enum(['log', 'metric', 'trace', 'deployment']),
  payload: z.record(z.any()),
});

// Incident Management Schemas
export const createIncidentSchema = z.object({
  title: z.string().min(5, 'Incident title must be descriptive'),
  summary: z.string().optional(),
  severity: z.enum(['P0', 'P1', 'P2', 'P3']),
  affectedServiceIds: z.array(z.string().uuid()).min(1, 'At least one service must be specified'),
  primaryServiceId: z.string().uuid().optional(),
});

export const updateIncidentStatusSchema = z.object({
  status: z.enum([
    'DETECTED',
    'TRIAGED',
    'ACKNOWLEDGED',
    'INVESTIGATING',
    'MITIGATING',
    'RESOLVED',
    'POSTMORTEM',
  ]),
  note: z.string().optional(),
});

// Remediation Action Approval Schema
export const approveRemediationSchema = z.object({
  actionId: z.string().uuid(),
  decision: z.enum(['APPROVE', 'REJECT']),
  comment: z.string().min(3, 'A comment or rationale is required for remediation decisions'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type CreateEnvironmentInput = z.infer<typeof createEnvironmentSchema>;
export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type CreateServiceDependencyInput = z.infer<typeof createServiceDependencySchema>;
export type TelemetryIngestInput = z.infer<typeof telemetryIngestSchema>;
export type CreateIncidentInput = z.infer<typeof createIncidentSchema>;
export type UpdateIncidentStatusInput = z.infer<typeof updateIncidentStatusSchema>;
export type ApproveRemediationInput = z.infer<typeof approveRemediationSchema>;
