import assert from 'node:assert/strict';
import test from 'node:test';
import {
  handleHealthRequest,
  handleLoginRequest,
  handleLogoutRequest,
  handleMeRequest,
  handleRegisterRequest,
} from './bff';
import {
  BffClientError,
  bffGetHealth,
  bffGetMe,
  bffLogin,
  bffLogout,
  bffRegister,
} from './client';
import { SESSION_COOKIE_MAX_AGE_SECONDS, SESSION_COOKIE_NAME } from './cookies';
import { validateSameOriginRequest } from './origin';
import { decideMiddlewareRedirect, getSafeRedirectPath } from './redirects';
import { extractVerifiedSession } from './server-session';

const SAME_ORIGIN = 'http://localhost:3000';

const SAMPLE_USER = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'sre.lead@example.com',
  fullName: 'Praveen P',
  isEmailVerified: false,
  avatarUrl: null,
  createdAt: '2026-12-04T07:00:00.000Z',
};

const SAMPLE_ORG = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Acme Reliability',
  slug: 'acme-reliability',
  plan: 'FREE',
  role: 'ORGANIZATION_OWNER' as const,
};

const SECOND_ORG = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Secondary Org',
  slug: 'secondary-org',
  plan: 'STARTER',
  role: 'SRE_RESPONDER' as const,
};

function makeJsonRequest(
  path: string,
  method: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {},
): Request {
  return new Request(`${SAME_ORIGIN}${path}`, {
    method,
    headers: {
      origin: SAME_ORIGIN,
      host: 'localhost:3000',
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...extraHeaders,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

test('POST /api/auth/login sets HttpOnly SameSite=Lax cookie on single-org login and omits accessToken from JSON', async () => {
  const req = makeJsonRequest('/api/auth/login', 'POST', {
    email: 'sre.lead@example.com',
    password: 'StrongPassword123',
  });

  const result = await handleLoginRequest(req, {
    env: { NODE_ENV: 'production', API_URL: 'http://internal-api:3001/api/v1' },
    fetchImpl: async (url) => {
      assert.equal(url, 'http://internal-api:3001/api/v1/auth/login');
      return new Response(
        JSON.stringify({
          accessToken: 'secret.jwt.token',
          tokenType: 'Bearer',
          expiresIn: '15m',
          user: SAMPLE_USER,
          organization: SAMPLE_ORG,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    },
  });

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    user: SAMPLE_USER,
    organization: SAMPLE_ORG,
  });
  assert.equal('accessToken' in result.body, false);

  assert.ok(result.cookie);
  assert.equal(result.cookie.name, SESSION_COOKIE_NAME);
  assert.equal(result.cookie.value, 'secret.jwt.token');
  assert.equal(result.cookie.httpOnly, true);
  assert.equal(result.cookie.sameSite, 'lax');
  assert.equal(result.cookie.path, '/');
  assert.equal(result.cookie.secure, true);
  assert.equal(result.cookie.maxAge, SESSION_COOKIE_MAX_AGE_SECONDS);
});

test('POST /api/auth/login sets Secure=false in development and handles invalid credentials without setting cookies', async () => {
  const req = makeJsonRequest('/api/auth/login', 'POST', {
    email: 'sre.lead@example.com',
    password: 'WrongPassword',
  });

  const result = await handleLoginRequest(req, {
    env: { NODE_ENV: 'development' },
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: 'Invalid email or password' }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      }),
  });

  assert.equal(result.status, 401);
  assert.equal(result.cookie, undefined);
  assert.deepEqual(result.body, {
    error: {
      code: 'UNAUTHORIZED',
      message: 'Invalid email or password',
      status: 401,
    },
  });
});

test('POST /api/auth/login supports two-step multi-organization selection without issuing cookie early', async () => {
  const step1Req = makeJsonRequest('/api/auth/login', 'POST', {
    email: 'sre.lead@example.com',
    password: 'StrongPassword123',
  });

  const step1 = await handleLoginRequest(step1Req, {
    env: { NODE_ENV: 'development' },
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          requiresOrganizationSelection: true,
          organizations: [SAMPLE_ORG, SECOND_ORG],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
  });

  assert.equal(step1.status, 200);
  assert.deepEqual(step1.body, {
    requiresOrganizationSelection: true,
    organizations: [SAMPLE_ORG, SECOND_ORG],
  });
  assert.equal(step1.cookie?.maxAge, 0);
  assert.equal(step1.cookie?.value, '');

  const step2Req = makeJsonRequest('/api/auth/login', 'POST', {
    email: 'sre.lead@example.com',
    password: 'StrongPassword123',
    organizationId: SECOND_ORG.id,
  });

  const step2 = await handleLoginRequest(step2Req, {
    env: { NODE_ENV: 'development' },
    fetchImpl: async (_url, init) => {
      const forwarded = JSON.parse(String(init?.body));
      assert.equal(forwarded.organizationId, SECOND_ORG.id);
      return new Response(
        JSON.stringify({
          accessToken: 'org2.jwt.token',
          tokenType: 'Bearer',
          expiresIn: '15m',
          user: SAMPLE_USER,
          organization: SECOND_ORG,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    },
  });

  assert.equal(step2.status, 200);
  assert.equal(step2.cookie?.value, 'org2.jwt.token');
  assert.equal(step2.cookie?.httpOnly, true);
  assert.equal(step2.cookie?.secure, false);
  assert.deepEqual(step2.body, {
    user: SAMPLE_USER,
    organization: SECOND_ORG,
  });
});

test('POST /api/auth/register enforces schema validation, duplicate conflict, and hides JWT on 201', async () => {
  const invalidReq = makeJsonRequest('/api/auth/register', 'POST', {
    email: 'not-an-email',
    password: 'weak',
    fullName: 'A',
    organizationName: 'B',
  });

  const invalidRes = await handleRegisterRequest(invalidReq, {
    env: { NODE_ENV: 'development' },
    fetchImpl: async () => {
      throw new Error('Backend should not be called on invalid Zod input');
    },
  });
  assert.equal(invalidRes.status, 400);
  assert.ok('error' in invalidRes.body);
  assert.equal(invalidRes.body.error.code, 'VALIDATION_ERROR');
  assert.ok((invalidRes.body.error.fields?.length ?? 0) >= 3);

  const dupReq = makeJsonRequest('/api/auth/register', 'POST', {
    email: 'sre.lead@example.com',
    password: 'StrongPassword123',
    fullName: 'Praveen P',
    organizationName: 'Acme Reliability',
  });
  const dupRes = await handleRegisterRequest(dupReq, {
    env: { NODE_ENV: 'development' },
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          message: 'An account with this email already exists',
        }),
        { status: 409, headers: { 'content-type': 'application/json' } },
      ),
  });
  assert.equal(dupRes.status, 409);
  assert.equal(dupRes.cookie, undefined);

  const okReq = makeJsonRequest('/api/auth/register', 'POST', {
    email: 'sre.lead@example.com',
    password: 'StrongPassword123',
    fullName: 'Praveen P',
    organizationName: 'Acme Reliability',
  });
  const okRes = await handleRegisterRequest(okReq, {
    env: { NODE_ENV: 'production', API_URL: 'http://internal-api:3001/api/v1' },
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          accessToken: 'reg.jwt.token',
          tokenType: 'Bearer',
          expiresIn: '15m',
          user: SAMPLE_USER,
          organization: SAMPLE_ORG,
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      ),
  });
  assert.equal(okRes.status, 201);
  assert.equal('accessToken' in okRes.body, false);
  assert.equal(okRes.cookie?.value, 'reg.jwt.token');
  assert.equal(okRes.cookie?.secure, true);
  assert.equal(okRes.cookie?.httpOnly, true);
  assert.equal(okRes.cookie?.sameSite, 'lax');
});

test('State-changing BFF routes reject missing or cross-site Origin with 403', async () => {
  const crossOriginReq = makeJsonRequest(
    '/api/auth/logout',
    'POST',
    undefined,
    { origin: 'https://evil.example.com' },
  );
  const crossRes = await handleLogoutRequest(crossOriginReq, {
    env: { NODE_ENV: 'production' },
  });
  assert.equal(crossRes.status, 403);
  assert.equal(crossRes.cookie, undefined);

  const missingOriginReq = new Request(`${SAME_ORIGIN}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', host: 'localhost:3000' },
    body: JSON.stringify({
      email: 'sre.lead@example.com',
      password: 'StrongPassword123',
    }),
  });
  const missingRes = await handleLoginRequest(missingOriginReq, {
    env: { NODE_ENV: 'development' },
  });
  assert.equal(missingRes.status, 403);
});

test('POST /api/auth/logout clears HttpOnly session cookie', async () => {
  const req = makeJsonRequest('/api/auth/logout', 'POST');
  const res = await handleLogoutRequest(req, { env: { NODE_ENV: 'production' } });

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true, sessionCleared: true });
  assert.ok(res.cookie);
  assert.equal(res.cookie.name, SESSION_COOKIE_NAME);
  assert.equal(res.cookie.value, '');
  assert.equal(res.cookie.maxAge, 0);
  assert.equal(res.cookie.httpOnly, true);
  assert.equal(res.cookie.sameSite, 'lax');
  assert.equal(res.cookie.secure, true);
});

test('GET /api/auth/me handles missing token, valid token, and expired token cookie clearing', async () => {
  const noCookieReq = new Request(`${SAME_ORIGIN}/api/auth/me`, { method: 'GET' });
  const missingRes = await handleMeRequest(noCookieReq, {
    env: { NODE_ENV: 'development' },
  });
  assert.equal(missingRes.status, 401);
  assert.equal(missingRes.cookie, undefined);

  const authedReq = new Request(`${SAME_ORIGIN}/api/auth/me`, {
    method: 'GET',
    headers: { cookie: `${SESSION_COOKIE_NAME}=valid.jwt.token` },
  });
  const okRes = await handleMeRequest(authedReq, {
    env: { NODE_ENV: 'development' },
    fetchImpl: async (_url, init) => {
      const headers = init?.headers as Record<string, string>;
      assert.equal(headers.authorization, 'Bearer valid.jwt.token');
      return new Response(
        JSON.stringify({ user: SAMPLE_USER, organization: SAMPLE_ORG }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    },
  });
  assert.equal(okRes.status, 200);
  assert.deepEqual(okRes.body, { user: SAMPLE_USER, organization: SAMPLE_ORG });

  const expiredRes = await handleMeRequest(authedReq, {
    env: { NODE_ENV: 'production', API_URL: 'http://internal-api:3001/api/v1' },
    fetchImpl: async () =>
      new Response(
        JSON.stringify({ message: 'Invalid or expired authentication token' }),
        { status: 401, headers: { 'content-type': 'application/json' } },
      ),
  });
  assert.equal(expiredRes.status, 401);
  assert.ok(expiredRes.cookie);
  assert.equal(expiredRes.cookie.maxAge, 0);
  assert.equal(expiredRes.cookie.value, '');
  assert.equal(expiredRes.cookie.secure, true);
});

test('Backend unavailable returns safe 503 without leaking internal details', async () => {
  const req = makeJsonRequest('/api/auth/login', 'POST', {
    email: 'sre.lead@example.com',
    password: 'StrongPassword123',
  });

  const downRes = await handleLoginRequest(req, {
    env: { NODE_ENV: 'development' },
    fetchImpl: async () => {
      throw new TypeError('connect ECONNREFUSED 127.0.0.1:3001');
    },
  });
  assert.equal(downRes.status, 503);
  assert.ok('error' in downRes.body);
  assert.equal(downRes.body.error.code, 'BACKEND_UNAVAILABLE');
  assert.equal(downRes.body.error.message.includes('ECONNREFUSED'), false);

  const healthDown = await handleHealthRequest({
    env: { NODE_ENV: 'development' },
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  assert.equal(healthDown.status, 503);
});

test('Middleware redirect decisions protect UX routes cleanly without redirect loops or open redirects', () => {
  assert.equal(
    decideMiddlewareRedirect('/dashboard', new URLSearchParams(), false)
      .redirectTo,
    '/login?next=%2Fdashboard',
  );
  assert.equal(
    decideMiddlewareRedirect('/login', new URLSearchParams(), true).redirectTo,
    '/dashboard',
  );
  assert.equal(
    decideMiddlewareRedirect('/register', new URLSearchParams(), true)
      .redirectTo,
    '/dashboard',
  );
  // Expired redirect must not bounce back to /dashboard before cookie clears
  assert.equal(
    decideMiddlewareRedirect(
      '/login',
      new URLSearchParams('reason=expired'),
      true,
    ).redirectTo,
    null,
  );
  assert.equal(getSafeRedirectPath('//evil.com'), '/dashboard');
  assert.equal(getSafeRedirectPath('https://evil.com'), '/dashboard');
  assert.equal(getSafeRedirectPath('/dashboard'), '/dashboard');
});

test('Browser BFF client wrappers handle session, multi-org selection, health 503 payload, and normalized errors', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url === '/api/auth/login') {
        return new Response(
          JSON.stringify({
            requiresOrganizationSelection: true,
            organizations: [SAMPLE_ORG, SECOND_ORG],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url === '/api/auth/register') {
        return new Response(
          JSON.stringify({
            error: {
              code: 'CONFLICT',
              message: 'An account with this email already exists',
              status: 409,
            },
          }),
          { status: 409, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url === '/api/auth/me') {
        return new Response(
          JSON.stringify({ user: SAMPLE_USER, organization: SAMPLE_ORG }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url === '/api/auth/logout') {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (url === '/api/health') {
        return new Response(
          JSON.stringify({
            status: 'unhealthy',
            service: 'incidentiq-api',
            version: '1.0.0',
            timestamp: '2026-12-04T00:00:00.000Z',
            uptimeSeconds: 12,
            checks: {
              api: { status: 'up' },
              postgres: { status: 'down', error: 'down' },
              redis: { status: 'up', latencyMs: 1 },
            },
          }),
          { status: 503, headers: { 'content-type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const loginRes = await bffLogin({
      email: 'sre.lead@example.com',
      password: 'StrongPassword123',
    });
    assert.ok('requiresOrganizationSelection' in loginRes);

    await assert.rejects(
      () =>
        bffRegister({
          email: 'sre.lead@example.com',
          password: 'StrongPassword123',
          fullName: 'Praveen P',
          organizationName: 'Acme',
        }),
      (err) => err instanceof BffClientError && err.status === 409,
    );

    const me = await bffGetMe();
    assert.equal(me.organization.slug, 'acme-reliability');

    await bffLogout();

    const health = await bffGetHealth();
    assert.equal(health.status, 'unhealthy');
    assert.equal(health.checks.postgres.status, 'down');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('validateSameOriginRequest ignores spoofed forwarded headers unless TRUST_PROXY=true', () => {
  const spoofedHeaders = new Headers({
    origin: 'https://evil.example.com',
    host: 'localhost:3000',
    'x-forwarded-host': 'evil.example.com',
    'x-forwarded-proto': 'https',
  });
  const spoofedBlocked = validateSameOriginRequest(
    spoofedHeaders,
    'http://localhost:3000/api/auth/login',
    { NODE_ENV: 'production' },
  );
  assert.equal(spoofedBlocked?.error.status, 403);
  assert.equal(spoofedBlocked?.error.code, 'CSRF_ORIGIN_MISMATCH');

  const validWithSpoofedFwd = new Headers({
    origin: 'http://localhost:3000',
    host: 'localhost:3000',
    'x-forwarded-host': 'evil.example.com',
    'x-forwarded-proto': 'https',
  });
  assert.equal(
    validateSameOriginRequest(
      validWithSpoofedFwd,
      'http://localhost:3000/api/auth/login',
      { NODE_ENV: 'production' },
    ),
    null,
  );

  const trustedProxyHeaders = new Headers({
    origin: 'https://app.incidentiq.io',
    host: 'internal:3000',
    'x-forwarded-host': 'app.incidentiq.io',
    'x-forwarded-proto': 'https',
  });
  assert.equal(
    validateSameOriginRequest(
      trustedProxyHeaders,
      'http://internal:3000/api/auth/login',
      { NODE_ENV: 'production', TRUST_PROXY: 'true' },
    ),
    null,
  );

  const invalidProtoHeaders = new Headers({
    origin: 'https://evil.example.com',
    host: 'internal:3000',
    'x-forwarded-host': 'evil.example.com',
    'x-forwarded-proto': 'javascript',
  });
  assert.equal(
    validateSameOriginRequest(
      invalidProtoHeaders,
      'http://internal:3000/api/auth/login',
      { NODE_ENV: 'production', TRUST_PROXY: 'true' },
    )?.error.status,
    403,
  );
});

test('getSafeRedirectPath rejects backslashes, encoded bypasses, control chars, and preserves valid paths', () => {
  assert.equal(getSafeRedirectPath('/\\evil.com'), '/dashboard');
  assert.equal(getSafeRedirectPath('//evil.com'), '/dashboard');
  assert.equal(getSafeRedirectPath('/%5cevil.com'), '/dashboard');
  assert.equal(getSafeRedirectPath('/%5Cevil.com'), '/dashboard');
  assert.equal(getSafeRedirectPath('/%255cevil.com'), '/dashboard');
  assert.equal(getSafeRedirectPath('/%2f/evil.com'), '/dashboard');
  assert.equal(getSafeRedirectPath('/%2F%2Fevil.com'), '/dashboard');
  assert.equal(getSafeRedirectPath('/\tevil.com'), '/dashboard');
  assert.equal(getSafeRedirectPath('/dashboard\r\n'), '/dashboard');
  assert.equal(getSafeRedirectPath('/dashboard/%E0%A4%A'), '/dashboard');
  assert.equal(getSafeRedirectPath('https://evil.com/dashboard'), '/dashboard');
  assert.equal(getSafeRedirectPath('javascript:alert(1)'), '/dashboard');
  assert.equal(getSafeRedirectPath('/dashboard'), '/dashboard');
  assert.equal(
    getSafeRedirectPath('/dashboard?tab=health#top'),
    '/dashboard?tab=health#top',
  );
  assert.equal(
    getSafeRedirectPath('  /incidents/inc-42?view=timeline  '),
    '/incidents/inc-42?view=timeline',
  );
});

test('extractVerifiedSession returns session only for valid HTTP 200 payloads', () => {
  assert.equal(extractVerifiedSession(null), null);
  assert.equal(
    extractVerifiedSession({
      status: 401,
      body: {
        error: { code: 'UNAUTHORIZED', message: 'Expired', status: 401 },
      },
    }),
    null,
  );
  assert.equal(
    extractVerifiedSession({
      status: 503,
      body: {
        error: {
          code: 'BACKEND_UNAVAILABLE',
          message: 'Unavailable',
          status: 503,
        },
      },
    }),
    null,
  );
  assert.deepEqual(
    extractVerifiedSession({
      status: 200,
      body: { user: SAMPLE_USER, organization: SAMPLE_ORG },
    }),
    { user: SAMPLE_USER, organization: SAMPLE_ORG },
  );
});
