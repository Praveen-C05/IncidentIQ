import {
  createEnvironmentSchema,
  createProjectSchema,
  createServiceDependencySchema,
  createServiceSchema,
} from '@incidentiq/validation';
import { z } from 'zod';
import { createZodDto } from '../../common/pipes/zod-validation.pipe';

export const serviceListQuerySchema = z
  .object({
    projectId: z.string().uuid('projectId must be a valid UUID').optional(),
    environmentId: z
      .string()
      .uuid('environmentId must be a valid UUID')
      .optional(),
  })
  .strict();

export const environmentListQuerySchema = z
  .object({
    projectId: z.string().uuid('projectId must be a valid UUID').optional(),
  })
  .strict();

export class ServiceListQueryDto extends createZodDto(serviceListQuerySchema) {}
export class EnvironmentListQueryDto extends createZodDto(
  environmentListQuerySchema,
) {}

export class CreateProjectDto extends createZodDto(createProjectSchema) {}
export class CreateEnvironmentDto extends createZodDto(
  createEnvironmentSchema,
) {}
export class CreateServiceDto extends createZodDto(createServiceSchema) {}
export class CreateServiceDependencyDto extends createZodDto(
  createServiceDependencySchema,
) {}
