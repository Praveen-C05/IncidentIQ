import assert from 'node:assert/strict';
import test from 'node:test';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { DatabaseService } from '../../database/database.service';
import { RedisService } from '../../redis/redis.service';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

async function createTestApp(
  postgresResult: { status: 'up' | 'down'; latencyMs?: number; error?: string },
  redisResult: { status: 'up' | 'down'; latencyMs?: number; error?: string },
): Promise<NestFastifyApplication> {
  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [
      HealthService,
      {
        provide: DatabaseService,
        useValue: { checkHealth: async () => postgresResult },
      },
      {
        provide: RedisService,
        useValue: { checkHealth: async () => redisResult },
      },
    ],
  }).compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter(),
  );
  app.setGlobalPrefix('api/v1');
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

test('GET /api/v1/health returns 200 and healthy when Postgres and Redis are up', async () => {
  const app = await createTestApp(
    { status: 'up', latencyMs: 2 },
    { status: 'up', latencyMs: 1 },
  );

  try {
    const res = await app.inject({ method: 'GET', url: '/api/v1/health' });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.status, 'healthy');
    assert.equal(body.service, 'incidentiq-api');
    assert.equal(body.version, '1.0.0');
    assert.equal(body.checks.api.status, 'up');
    assert.equal(body.checks.postgres.status, 'up');
    assert.equal(body.checks.redis.status, 'up');
  } finally {
    await app.close();
  }
});

test('GET /api/v1/health returns 200 and degraded when Postgres is up and Redis is down', async () => {
  const app = await createTestApp(
    { status: 'up', latencyMs: 3 },
    { status: 'down', error: 'Redis health check failed' },
  );

  try {
    const res = await app.inject({ method: 'GET', url: '/api/v1/health' });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.status, 'degraded');
    assert.equal(body.checks.postgres.status, 'up');
    assert.equal(body.checks.redis.status, 'down');
  } finally {
    await app.close();
  }
});

test('GET /api/v1/health returns 503 and unhealthy when PostgreSQL is down', async () => {
  const app = await createTestApp(
    { status: 'down', error: 'PostgreSQL health check failed' },
    { status: 'up', latencyMs: 1 },
  );

  try {
    const res = await app.inject({ method: 'GET', url: '/api/v1/health' });
    assert.equal(res.statusCode, 503);
    const body = res.json();
    assert.equal(body.status, 'unhealthy');
    assert.equal(body.checks.api.status, 'up');
    assert.equal(body.checks.postgres.status, 'down');
    assert.equal(body.checks.redis.status, 'up');
  } finally {
    await app.close();
  }
});

test('GET /api/v1/health/live returns 200 without querying Postgres or Redis', async () => {
  const app = await createTestApp(
    { status: 'down', error: 'PostgreSQL health check failed' },
    { status: 'down', error: 'Redis health check failed' },
  );

  try {
    const res = await app.inject({ method: 'GET', url: '/api/v1/health/live' });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'incidentiq-api');
  } finally {
    await app.close();
  }
});
