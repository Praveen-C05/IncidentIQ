import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import {
  DependencyHealthCheck,
  withHealthTimeout,
} from '../common/health.types';

const REDIS_CONNECT_TIMEOUT_MS = 2000;
const REDIS_PING_TIMEOUT_MS = 2000;
const MAX_RETRY_ATTEMPTS = 3;

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private redisUrl: string | undefined;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    this.redisUrl = this.configService.get<string>('REDIS_URL');

    if (!this.redisUrl) {
      this.logger.warn(
        'REDIS_URL is not configured. API starting in degraded mode without Redis.',
      );
      return;
    }

    this.logger.log('Initializing optional Redis connection...');
    this.client = this.createClient(this.redisUrl);

    try {
      await withHealthTimeout(
        this.client.connect(),
        REDIS_CONNECT_TIMEOUT_MS,
        'Redis initial connection timed out',
      );
      this.logger.log('Redis connection established.');
    } catch {
      this.logger.warn(
        'Redis is unavailable during startup. API will continue running in degraded mode.',
      );
    }
  }

  private createClient(url: string): Redis {
    const client = new Redis(url, {
      lazyConnect: true,
      connectTimeout: REDIS_CONNECT_TIMEOUT_MS,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      retryStrategy: (times: number) =>
        times <= MAX_RETRY_ATTEMPTS ? Math.min(times * 300, 1000) : null,
    });

    // Attach an error listener so socket failures never trigger unhandled error events.
    client.on('error', () => {
      this.logger.debug('Redis client encountered a connection error.');
    });

    return client;
  }

  /**
   * Executes a live bounded PING against Redis without exposing credentials or URLs.
   */
  async checkHealth(): Promise<DependencyHealthCheck> {
    if (!this.redisUrl) {
      return {
        status: 'down',
        error: 'Redis is not configured',
      };
    }

    const startTime = performance.now();

    try {
      if (!this.client || this.client.status === 'end') {
        if (this.client) {
          this.client.disconnect();
        }
        this.client = this.createClient(this.redisUrl);
      }

      if (this.client.status === 'wait') {
        await withHealthTimeout(
          this.client.connect(),
          REDIS_CONNECT_TIMEOUT_MS,
          'Redis connection timed out',
        );
      }

      const response = await withHealthTimeout(
        this.client.ping(),
        REDIS_PING_TIMEOUT_MS,
        'Redis health check timed out',
      );

      if (response !== 'PONG') {
        return {
          status: 'down',
          error: 'Unexpected Redis PING response',
        };
      }

      return {
        status: 'up',
        latencyMs: Math.max(0, Math.round(performance.now() - startTime)),
      };
    } catch {
      this.logger.warn('Redis live health check failed.');
      return {
        status: 'down',
        error: 'Redis health check failed',
      };
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.client) {
      return;
    }

    const client = this.client;
    this.client = null;

    try {
      if (client.status === 'ready') {
        await client.quit();
      } else {
        client.disconnect();
      }
      this.logger.log('Redis connection closed.');
    } catch {
      client.disconnect();
    }
  }
}
