import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { ALLOWED_USER_ROLES, AuthContext } from '../auth/auth.types';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { TenantAuthGuard } from '../auth/guards/tenant-auth.guard';
import {
  CreateEnvironmentDto,
  CreateProjectDto,
  CreateServiceDependencyDto,
  CreateServiceDto,
  EnvironmentListQueryDto,
  ServiceListQueryDto,
} from './services.dto';
import { type AuditRequestMetadata, ServicesService } from './services.service';

const PROJECT_ADMIN_ROLES = [
  'ORGANIZATION_OWNER',
  'ORGANIZATION_ADMIN',
  'PLATFORM_OPERATOR',
] as const;

const SERVICE_WRITE_ROLES = [
  'ORGANIZATION_OWNER',
  'ORGANIZATION_ADMIN',
  'PLATFORM_OPERATOR',
  'SERVICE_OWNER',
] as const;

function extractAuditMetadata(request: FastifyRequest): AuditRequestMetadata {
  const rawUa = request.headers['user-agent'];
  return {
    ipAddress: request.ip,
    userAgent: typeof rawUa === 'string' ? rawUa : undefined,
  };
}

@ApiTags('Services & Topology')
@ApiBearerAuth()
@UseGuards(TenantAuthGuard, RolesGuard)
@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get()
  @Roles(...ALLOWED_USER_ROLES)
  @ApiOperation({ summary: 'List tenant-scoped monitored services' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Insufficient role permissions' })
  findAll(
    @CurrentAuth() auth: AuthContext,
    @Query() query: ServiceListQueryDto,
  ) {
    return this.servicesService.findAll(auth.organizationId, {
      projectId: query.projectId,
      environmentId: query.environmentId,
    });
  }

  @Get('projects')
  @Roles(...ALLOWED_USER_ROLES)
  @ApiOperation({ summary: 'List tenant-scoped projects and environments' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Insufficient role permissions' })
  findProjects(@CurrentAuth() auth: AuthContext) {
    return this.servicesService.findProjects(auth.organizationId);
  }

  @Post('projects')
  @Roles(...PROJECT_ADMIN_ROLES)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a project within the authenticated tenant' })
  @ApiResponse({ status: 201, description: 'Project created' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Insufficient role permissions' })
  @ApiResponse({ status: 409, description: 'Duplicate project slug' })
  createProject(
    @CurrentAuth() auth: AuthContext,
    @Body() body: CreateProjectDto,
    @Req() request: FastifyRequest,
  ) {
    return this.servicesService.createProject(
      auth,
      body,
      extractAuditMetadata(request),
    );
  }

  @Get('projects/:projectId/environments')
  @Roles(...ALLOWED_USER_ROLES)
  @ApiOperation({ summary: 'List environments for a tenant project' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Insufficient role permissions' })
  @ApiResponse({ status: 404, description: 'Project not found in tenant' })
  findProjectEnvironments(
    @CurrentAuth() auth: AuthContext,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.servicesService.findEnvironments(
      auth.organizationId,
      projectId,
    );
  }

  @Post('projects/:projectId/environments')
  @Roles(...PROJECT_ADMIN_ROLES)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an environment inside a tenant project' })
  @ApiResponse({ status: 201, description: 'Environment created' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Insufficient role permissions' })
  @ApiResponse({ status: 404, description: 'Project not found in tenant' })
  @ApiResponse({ status: 409, description: 'Duplicate environment slug' })
  createEnvironment(
    @CurrentAuth() auth: AuthContext,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() body: CreateEnvironmentDto,
    @Req() request: FastifyRequest,
  ) {
    return this.servicesService.createEnvironment(
      auth,
      projectId,
      body,
      extractAuditMetadata(request),
    );
  }

  @Get('environments')
  @Roles(...ALLOWED_USER_ROLES)
  @ApiOperation({ summary: 'List tenant-scoped environments' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Insufficient role permissions' })
  @ApiResponse({ status: 404, description: 'Project not found in tenant' })
  findEnvironments(
    @CurrentAuth() auth: AuthContext,
    @Query() query: EnvironmentListQueryDto,
  ) {
    return this.servicesService.findEnvironments(
      auth.organizationId,
      query.projectId,
    );
  }

  @Get('topology')
  @Roles(...ALLOWED_USER_ROLES)
  @ApiOperation({ summary: 'Get tenant-scoped service dependency topology graph' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Insufficient role permissions' })
  getTopology(
    @CurrentAuth() auth: AuthContext,
    @Query() query: ServiceListQueryDto,
  ) {
    return this.servicesService.getTopology(auth.organizationId, {
      projectId: query.projectId,
      environmentId: query.environmentId,
    });
  }

  @Post()
  @Roles(...SERVICE_WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a service within a tenant project environment' })
  @ApiResponse({ status: 201, description: 'Service created' })
  @ApiResponse({ status: 400, description: 'Validation or hierarchy error' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Insufficient role permissions' })
  @ApiResponse({ status: 404, description: 'Project or environment not found in tenant' })
  @ApiResponse({ status: 409, description: 'Duplicate service slug' })
  createService(
    @CurrentAuth() auth: AuthContext,
    @Body() body: CreateServiceDto,
    @Req() request: FastifyRequest,
  ) {
    return this.servicesService.createService(
      auth,
      body,
      extractAuditMetadata(request),
    );
  }

  @Post('dependencies')
  @Roles(...SERVICE_WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a dependency edge between two tenant services' })
  @ApiResponse({ status: 201, description: 'Service dependency created' })
  @ApiResponse({ status: 400, description: 'Validation or self-dependency error' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Insufficient role permissions' })
  @ApiResponse({ status: 404, description: 'Upstream or downstream service not found in tenant' })
  @ApiResponse({ status: 409, description: 'Dependency edge already exists' })
  createDependency(
    @CurrentAuth() auth: AuthContext,
    @Body() body: CreateServiceDependencyDto,
    @Req() request: FastifyRequest,
  ) {
    return this.servicesService.createDependency(
      auth,
      body,
      extractAuditMetadata(request),
    );
  }

  @Get(':id')
  @Roles(...ALLOWED_USER_ROLES)
  @ApiOperation({ summary: 'Get tenant-scoped service details by ID' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Insufficient role permissions' })
  @ApiResponse({ status: 404, description: 'Service not found in tenant' })
  findOne(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.servicesService.findOne(auth.organizationId, id);
  }
}
