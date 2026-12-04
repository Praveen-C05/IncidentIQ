import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import {
  HealthService,
  LivenessResponse,
  SystemHealthResponse,
} from './health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({
    summary: 'System health check with live PostgreSQL and Redis probes',
  })
  @ApiOkResponse({
    description:
      'System is healthy (all dependencies up) or degraded (PostgreSQL up, Redis unavailable)',
  })
  @ApiServiceUnavailableResponse({
    description: 'System is unhealthy (required PostgreSQL dependency is down)',
  })
  async check(
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SystemHealthResponse> {
    const health = await this.healthService.getHealth();

    reply.code(
      health.status === 'unhealthy'
        ? HttpStatus.SERVICE_UNAVAILABLE
        : HttpStatus.OK,
    );

    return health;
  }

  @Get('live')
  @ApiOperation({
    summary: 'Lightweight API liveness check (no external dependency queries)',
  })
  @ApiOkResponse({
    description: 'API process is alive and responding',
  })
  live(): LivenessResponse {
    return this.healthService.getLiveness();
  }
}
