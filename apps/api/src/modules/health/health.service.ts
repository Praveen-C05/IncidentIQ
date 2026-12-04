import { Injectable } from '@nestjs/common';
import { DependencyHealthCheck } from '../../common/health.types';
import { DatabaseService } from '../../database/database.service';
import { RedisService } from '../../redis/redis.service';

export type OverallHealthStatus = 'healthy' | 'degraded' | 'unhealthy';

export interface SystemHealthResponse {
  status: OverallHealthStatus;
  service: string;
  version: string;
  timestamp: string;
  uptimeSeconds: number;
  checks: {
    api: { status: 'up' };
    postgres: DependencyHealthCheck;
    redis: DependencyHealthCheck;
  };
}

export interface LivenessResponse {
  status: 'ok';
  service: string;
  version: string;
  timestamp: string;
  uptimeSeconds: number;
}

@Injectable()
export class HealthService {
  private readonly serviceName = 'incidentiq-api';
  private readonly serviceVersion = '1.0.0';

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly redisService: RedisService,
  ) {}

  /**
   * Checks PostgreSQL (required) and Redis (optional) concurrently to determine overall system health.
   */
  async getHealth(): Promise<SystemHealthResponse> {
    const [postgres, redis] = await Promise.all([
      this.databaseService.checkHealth(),
      this.redisService.checkHealth(),
    ]);

    const status: OverallHealthStatus =
      postgres.status === 'down'
        ? 'unhealthy'
        : redis.status === 'down'
          ? 'degraded'
          : 'healthy';

    return {
      status,
      service: this.serviceName,
      version: this.serviceVersion,
      timestamp: new Date().toISOString(),
      uptimeSeconds: process.uptime(),
      checks: {
        api: { status: 'up' },
        postgres,
        redis,
      },
    };
  }

  /**
   * Lightweight liveness response without querying external dependencies.
   */
  getLiveness(): LivenessResponse {
    return {
      status: 'ok',
      service: this.serviceName,
      version: this.serviceVersion,
      timestamp: new Date().toISOString(),
      uptimeSeconds: process.uptime(),
    };
  }
}
