import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../app.module';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';

let app: NestFastifyApplication;

before(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  app = moduleRef.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter(),
  );
  app.useGlobalPipes(new ZodValidationPipe());
  app.setGlobalPrefix('api/v1');

  await app.init();
  await app.getHttpAdapter().getInstance().ready();
});

after(async () => {
  if (app) {
    await app.close();
  }
});

test('POST /api/v1/auth/register enforces rate limit (5 requests/min) with generic 429', async () => {
  // Use invalid payload so ZodValidationPipe rejects before touching the database;
  // ThrottlerGuard runs prior to validation pipes.
  for (let i = 0; i < 5; i += 1) {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { email: 'invalid' },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(res.headers['x-ratelimit-limit'], '5');
  }

  const throttled = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: { email: 'invalid' },
  });
  assert.equal(throttled.statusCode, 429);
  assert.ok(throttled.headers['retry-after']);
  assert.match(
    throttled.json().message,
    /Too many authentication attempts/i,
  );
});

test('POST /api/v1/auth/login enforces rate limit (10 requests/min) with generic 429', async () => {
  for (let i = 0; i < 10; i += 1) {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'rate-limit-check@example.com', password: 'WrongPassword123' },
    });
    assert.equal(res.statusCode, 401);
    assert.equal(res.headers['x-ratelimit-limit'], '10');
  }

  const throttled = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email: 'rate-limit-check@example.com', password: 'WrongPassword123' },
  });
  assert.equal(throttled.statusCode, 429);
  assert.ok(throttled.headers['retry-after']);
  assert.match(
    throttled.json().message,
    /Too many authentication attempts/i,
  );
});

test('Health endpoints are not throttled by auth rate limits', async () => {
  for (let i = 0; i < 12; i += 1) {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/health/live',
    });
    assert.equal(res.statusCode, 200);
  }
});
