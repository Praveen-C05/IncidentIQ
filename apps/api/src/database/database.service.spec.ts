import assert from 'node:assert/strict';
import test from 'node:test';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from './database.service';

test('DatabaseService.withTenant rejects invalid or empty organizationId before querying DB', async () => {
  const service = new DatabaseService({
    get: () => undefined,
  } as unknown as ConfigService);

  await assert.rejects(
    () => service.withTenant('', async () => 'ok'),
    BadRequestException,
  );
  await assert.rejects(
    () => service.withTenant('not-a-uuid', async () => 'ok'),
    BadRequestException,
  );
});

test('DatabaseService.withTenant fails cleanly if db is not initialized', async () => {
  const service = new DatabaseService({
    get: () => undefined,
  } as unknown as ConfigService);

  await assert.rejects(
    () =>
      service.withTenant(
        '11111111-1111-4111-8111-111111111111',
        async () => 'ok',
      ),
    ServiceUnavailableException,
  );
});

test('DatabaseService.withTenant sets transaction-local app.current_organization_id and passes tx handle', async () => {
  const service = new DatabaseService({
    get: () => undefined,
  } as unknown as ConfigService);

  const executedQueries: unknown[] = [];
  const fakeTx = {
    execute: async (query: unknown) => {
      executedQueries.push(query);
      return [];
    },
  };

  let transactionUsed = false;
  (service as unknown as { db: unknown }).db = {
    transaction: async (fn: (tx: typeof fakeTx) => Promise<unknown>) => {
      transactionUsed = true;
      return fn(fakeTx);
    },
  };

  const orgId = '22222222-2222-4222-8222-222222222222';
  const result = await service.withTenant(orgId, async (tx) => {
    assert.equal(tx, fakeTx);
    return 'isolated-result';
  });

  assert.equal(transactionUsed, true);
  assert.equal(result, 'isolated-result');
  assert.equal(executedQueries.length, 1);
});

test('validateEnvironment enforces AUTH_DATABASE_URL and IDENTITY_DATABASE_URL in production while allowing them to be omitted in dev/test', () => {
  const { validateEnvironment } = require('../common/config/env.validation');

  const devEnv = validateEnvironment({
    NODE_ENV: 'development',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
    JWT_SECRET: 'a-very-long-development-secret-at-least-32-chars',
  });
  assert.equal(devEnv.AUTH_DATABASE_URL, undefined);
  assert.equal(devEnv.IDENTITY_DATABASE_URL, undefined);

  assert.throws(
    () =>
      validateEnvironment({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
        JWT_SECRET: 'a-very-long-production-secret-at-least-32-chars',
      }),
    /AUTH_DATABASE_URL/,
  );

  assert.throws(
    () =>
      validateEnvironment({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://app:pass@localhost:5432/db',
        AUTH_DATABASE_URL: 'postgresql://auth:pass@localhost:5432/db',
        JWT_SECRET: 'a-very-long-production-secret-at-least-32-chars',
      }),
    /IDENTITY_DATABASE_URL/,
  );

  const prodEnv = validateEnvironment({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://app:pass@localhost:5432/db',
    AUTH_DATABASE_URL: 'postgresql://auth:pass@localhost:5432/db',
    IDENTITY_DATABASE_URL: 'postgresql://identity:pass@localhost:5432/db',
    JWT_SECRET: 'a-very-long-production-secret-at-least-32-chars',
  });
  assert.equal(prodEnv.AUTH_DATABASE_URL, 'postgresql://auth:pass@localhost:5432/db');
  assert.equal(
    prodEnv.IDENTITY_DATABASE_URL,
    'postgresql://identity:pass@localhost:5432/db',
  );
});
