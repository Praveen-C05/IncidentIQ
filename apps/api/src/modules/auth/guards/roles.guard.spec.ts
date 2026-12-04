import assert from 'node:assert/strict';
import test from 'node:test';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@incidentiq/shared';
import { ROLES_METADATA_KEY } from '../decorators/roles.decorator';
import { RolesGuard } from './roles.guard';

function createMockContext(role?: UserRole): {
  context: ExecutionContext;
  handler: () => void;
  targetClass: new () => unknown;
} {
  const handler = () => undefined;
  class DummyController {}
  const request: { auth?: { userId: string; organizationId: string; role: UserRole; email: string } } =
    role
      ? {
          auth: {
            userId: '11111111-1111-4111-8111-111111111111',
            organizationId: '22222222-2222-4222-8222-222222222222',
            role,
            email: 'tester@example.com',
          },
        }
      : {};

  const context = {
    getHandler: () => handler,
    getClass: () => DummyController,
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;

  return { context, handler, targetClass: DummyController };
}

test('RolesGuard allows request when @Roles metadata is missing', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);
  const { context } = createMockContext(undefined);

  assert.equal(guard.canActivate(context), true);
});

test('RolesGuard throws ForbiddenException when roles are required but request.auth is missing', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);
  const { context, handler } = createMockContext(undefined);

  Reflect.defineMetadata(ROLES_METADATA_KEY, ['ORGANIZATION_OWNER'], handler);

  assert.throws(() => guard.canActivate(context), ForbiddenException);
});

test('RolesGuard allows request when request.auth.role is in required roles', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);
  const { context, handler } = createMockContext('ORGANIZATION_OWNER');

  Reflect.defineMetadata(
    ROLES_METADATA_KEY,
    ['ORGANIZATION_OWNER', 'ORGANIZATION_ADMIN'],
    handler,
  );

  assert.equal(guard.canActivate(context), true);
});

test('RolesGuard throws ForbiddenException when request.auth.role is not permitted', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);
  const { context, handler } = createMockContext('VIEWER');

  Reflect.defineMetadata(
    ROLES_METADATA_KEY,
    ['ORGANIZATION_OWNER', 'ORGANIZATION_ADMIN'],
    handler,
  );

  assert.throws(() => guard.canActivate(context), ForbiddenException);
});
