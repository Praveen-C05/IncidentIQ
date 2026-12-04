import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after, before } from 'node:test';
import helmet from '@fastify/helmet';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { SignJWT } from 'jose';
import postgres from 'postgres';
import { AppModule } from '../../app.module';
import { validateEnvironment } from '../../common/config/env.validation';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { DatabaseService } from '../../database/database.service';
import * as schema from '../../database/schema';
import {
  organizationMembers,
  organizations,
  users,
} from '../../database/schema';
import { AuthService } from './auth.service';

let app: NestFastifyApplication;
let databaseService: DatabaseService;
let authService: AuthService;
let adminSql: postgres.Sql | undefined;
let adminDb: PostgresJsDatabase<typeof schema> | undefined;

const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];

before(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  app = moduleRef.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter(),
  );

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: [`'self'`],
        scriptSrc: [`'self'`, `'unsafe-inline'`],
        styleSrc: [`'self'`, `'unsafe-inline'`],
        imgSrc: [`'self'`, 'data:', 'https:'],
        connectSrc: [`'self'`],
      },
    },
  });

  app.useGlobalPipes(new ZodValidationPipe());
  app.setGlobalPrefix('api/v1');

  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  databaseService = moduleRef.get(DatabaseService);
  authService = moduleRef.get(AuthService);

  const adminUrl = process.env.DATABASE_MIGRATION_URL;
  if (adminUrl) {
    adminSql = postgres(adminUrl, { max: 2 });
    adminDb = drizzle(adminSql, { schema });
  }
});

after(async () => {
  // Clean up only the isolated records created by this test suite.
  const cleanupDb = adminDb ?? databaseService?.db;
  try {
    if (cleanupDb) {
      if (createdOrgIds.length > 0) {
        await cleanupDb
          .delete(organizations)
          .where(inArray(organizations.id, createdOrgIds));
      }
      if (createdUserIds.length > 0) {
        await cleanupDb
          .delete(users)
          .where(inArray(users.id, createdUserIds));
      }
    }
  } finally {
    if (adminSql) {
      await adminSql.end().catch(() => undefined);
    }
    if (app) {
      await app.close();
    }
  }
});

test('validateEnvironment rejects missing or short JWT_SECRET', () => {
  assert.throws(() =>
    validateEnvironment({
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      JWT_SECRET: 'too-short',
    }),
  );

  assert.throws(() =>
    validateEnvironment({
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
    }),
  );
});

test('AuthService hashes passwords with Argon2id and verifies them securely', async () => {
  const rawPassword = 'StrongPassword123!';
  const hash = await authService.hashPassword(rawPassword);

  assert.ok(hash.startsWith('$argon2id$'));
  assert.notEqual(hash, rawPassword);
  assert.equal(await argon2.verify(hash, rawPassword), true);
  assert.equal(await authService.verifyPassword(hash, rawPassword), true);
  assert.equal(await authService.verifyPassword(hash, 'WrongPass123!'), false);
});

test('POST /api/v1/auth/register creates user, organization, and ORGANIZATION_OWNER membership transactionally', async () => {
  const uniqueId = randomUUID().slice(0, 8);
  const email = `auth-test-${uniqueId}@example.com`;
  const orgName = `Test Org ${uniqueId}`;

  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      email: `  ${email.toUpperCase()}  `,
      password: 'ValidPassword123',
      fullName: 'Test Engineer',
      organizationName: orgName,
      role: 'PLATFORM_OPERATOR', // Must be ignored/overridden server-side
    },
  });

  assert.equal(res.statusCode, 201);
  const body = res.json();
  assert.ok(body.accessToken);
  assert.equal(body.tokenType, 'Bearer');
  assert.equal(body.expiresIn, '15m');
  assert.equal(body.user.email, email);
  assert.equal(body.user.isEmailVerified, false);
  assert.equal('passwordHash' in body.user, false);
  assert.equal(body.organization.name, orgName);
  assert.equal(body.organization.role, 'ORGANIZATION_OWNER');

  createdUserIds.push(body.user.id);
  createdOrgIds.push(body.organization.id);

  // Verify database state directly via identityDb
  const [dbMember] = await databaseService.identityDb
    .select({
      organizationId: organizationMembers.organizationId,
      userId: organizationMembers.userId,
      role: organizationMembers.role,
    })
    .from(organizationMembers)
    .where(
      and(
        eq(organizationMembers.userId, body.user.id),
        eq(organizationMembers.organizationId, body.organization.id),
      ),
    );
  assert.equal(dbMember?.role, 'ORGANIZATION_OWNER');
});

test('POST /api/v1/auth/register rejects duplicate email with 409 Conflict', async () => {
  const uniqueId = randomUUID().slice(0, 8);
  const email = `dup-test-${uniqueId}@example.com`;

  const first = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      email,
      password: 'ValidPassword123',
      fullName: 'First User',
      organizationName: `First Org ${uniqueId}`,
    },
  });
  assert.equal(first.statusCode, 201);
  const firstBody = first.json();
  createdUserIds.push(firstBody.user.id);
  createdOrgIds.push(firstBody.organization.id);

  const second = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      email: email.toUpperCase(),
      password: 'ValidPassword123',
      fullName: 'Duplicate User',
      organizationName: `Second Org ${uniqueId}`,
    },
  });
  assert.equal(second.statusCode, 409);
});

test('POST /api/v1/auth/register returns 400 Bad Request on invalid Zod input', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      email: 'not-an-email',
      password: 'weak',
      fullName: 'A',
      organizationName: 'B',
    },
  });

  assert.equal(res.statusCode, 400);
  const body = res.json();
  assert.equal(body.message, 'Validation failed');
  assert.ok(Array.isArray(body.errors) && body.errors.length > 0);
});

test('POST /api/v1/auth/login supports single-org login, multi-org selection, and generic invalid credentials', async () => {
  const uniqueId = randomUUID().slice(0, 8);
  const email = `login-test-${uniqueId}@example.com`;
  const password = 'LoginPass123';

  const regRes = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      email,
      password,
      fullName: 'Login User',
      organizationName: `Primary Org ${uniqueId}`,
    },
  });
  assert.equal(regRes.statusCode, 201);
  const regBody = regRes.json();
  createdUserIds.push(regBody.user.id);
  createdOrgIds.push(regBody.organization.id);

  // Valid single-org login
  const okLogin = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email, password },
  });
  assert.equal(okLogin.statusCode, 200);
  const okBody = okLogin.json();
  assert.ok(okBody.accessToken);
  assert.equal(okBody.organization.id, regBody.organization.id);
  assert.equal('passwordHash' in okBody.user, false);

  // Wrong password and unknown email must produce identical generic 401 message
  const badPass = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email, password: 'WrongPassword123' },
  });
  const unknownEmail = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email: `missing-${uniqueId}@example.com`, password },
  });
  assert.equal(badPass.statusCode, 401);
  assert.equal(unknownEmail.statusCode, 401);
  assert.equal(badPass.json().message, unknownEmail.json().message);

  // Add user to a second organization to test multi-org login behavior
  const [secondOrg] = await databaseService.identityDb.execute<{
    id: string;
    name: string;
    slug: string;
    plan: string;
  }>(sql`
    INSERT INTO public.organizations (name, slug, plan)
    VALUES (${`Secondary Org ${uniqueId}`}, ${`secondary-org-${uniqueId}`}, ${'FREE'})
    RETURNING id, name, slug, plan
  `);
  createdOrgIds.push(secondOrg.id);

  await databaseService.identityDb.execute(sql`
    INSERT INTO public.organization_members (organization_id, user_id, role)
    VALUES (${secondOrg.id}, ${regBody.user.id}, ${'SRE_RESPONDER'})
  `);

  // Multi-org login without organizationId requires explicit selection and issues no token
  const multiPrompt = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email, password },
  });
  assert.equal(multiPrompt.statusCode, 200);
  const promptBody = multiPrompt.json();
  assert.equal(promptBody.requiresOrganizationSelection, true);
  assert.equal(promptBody.accessToken, undefined);
  assert.equal(promptBody.organizations.length, 2);

  // Multi-org login with explicit valid organizationId succeeds with that role
  const selectedLogin = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email, password, organizationId: secondOrg.id },
  });
  assert.equal(selectedLogin.statusCode, 200);
  const selectedBody = selectedLogin.json();
  assert.ok(selectedBody.accessToken);
  assert.equal(selectedBody.organization.id, secondOrg.id);
  assert.equal(selectedBody.organization.role, 'SRE_RESPONDER');

  // Multi-org login with non-member organizationId is rejected
  const foreignLogin = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email, password, organizationId: randomUUID() },
  });
  assert.equal(foreignLogin.statusCode, 403);
});

test('GET /api/v1/auth/me enforces JWT, expiration, live DB membership, and strips sensitive fields', async () => {
  const uniqueId = randomUUID().slice(0, 8);
  const email = `me-test-${uniqueId}@example.com`;

  const regBody = await authService.register({
    email,
    password: 'ValidPassword123',
    fullName: 'Me User',
    organizationName: `Me Org ${uniqueId}`,
  });
  createdUserIds.push(regBody.user.id);
  createdOrgIds.push(regBody.organization.id);

  // 1. Missing Authorization header -> 401
  const noAuth = await app.inject({ method: 'GET', url: '/api/v1/auth/me' });
  assert.equal(noAuth.statusCode, 401);

  // 2. Invalid JWT -> 401
  const invalidJwt = await app.inject({
    method: 'GET',
    url: '/api/v1/auth/me',
    headers: { authorization: 'Bearer invalid.jwt.token' },
  });
  assert.equal(invalidJwt.statusCode, 401);

  // 3. Expired JWT -> 401
  const secretKey = new TextEncoder().encode(process.env.JWT_SECRET);
  const expiredToken = await new SignJWT({
    orgId: regBody.organization.id,
    email,
    tokenType: 'access',
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(regBody.user.id)
    .setIssuer('incidentiq-api')
    .setAudience('incidentiq-web')
    .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
    .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
    .sign(secretKey);

  const expiredRes = await app.inject({
    method: 'GET',
    url: '/api/v1/auth/me',
    headers: { authorization: `Bearer ${expiredToken}` },
  });
  assert.equal(expiredRes.statusCode, 401);

  // 4. Valid JWT -> 200 with safe user & org, plus Helmet security headers
  const meRes = await app.inject({
    method: 'GET',
    url: '/api/v1/auth/me',
    headers: { authorization: `Bearer ${regBody.accessToken}` },
  });
  assert.equal(meRes.statusCode, 200);
  assert.equal(meRes.headers['x-content-type-options'], 'nosniff');
  const meBody = meRes.json();
  assert.equal(meBody.user.id, regBody.user.id);
  assert.equal(meBody.user.email, email);
  assert.equal(meBody.user.isEmailVerified, false);
  assert.equal('passwordHash' in meBody.user, false);
  assert.equal(meBody.organization.id, regBody.organization.id);
  assert.equal(meBody.organization.role, 'ORGANIZATION_OWNER');

  // 5. Missing/revoked organization membership -> 403 Forbidden
  const deleteDb = adminDb ?? databaseService.db;
  await deleteDb
    .delete(organizationMembers)
    .where(
      and(
        eq(organizationMembers.userId, regBody.user.id),
        eq(organizationMembers.organizationId, regBody.organization.id),
      ),
    );

  const revokedRes = await app.inject({
    method: 'GET',
    url: '/api/v1/auth/me',
    headers: { authorization: `Bearer ${regBody.accessToken}` },
  });
  assert.equal(revokedRes.statusCode, 403);
});

test('Health endpoints remain public when authentication is active', async () => {
  const liveRes = await app.inject({
    method: 'GET',
    url: '/api/v1/health/live',
  });
  assert.equal(liveRes.statusCode, 200);
  assert.equal(liveRes.json().status, 'ok');
});
