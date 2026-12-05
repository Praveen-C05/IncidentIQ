import { loginSchema, registerSchema } from '@incidentiq/validation';
import { getServerApiBaseUrl, isProductionEnvironment } from './config';
import {
  buildClearSessionCookieOptions,
  buildSetSessionCookieOptions,
  SESSION_COOKIE_NAME,
  type SessionCookieOptions,
} from './cookies';
import { validateSameOriginRequest } from './origin';
import type {
  ApiErrorEnvelope,
  BackendAuthSuccessResponse,
  BffAuthSessionResponse,
  NormalizedApiError,
  OrganizationSelectionRequiredResponse,
  SystemHealthResponse,
  ValidationFieldError,
} from './types';

export interface BffDependencies {
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
}

export interface BffResult<TBody = unknown> {
  status: number;
  body: TBody;
  cookie?: SessionCookieOptions;
  headers?: Record<string, string>;
}

const DEFAULT_TIMEOUT_MS = 8000;

function extractCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) {
    return null;
  }

  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) {
      continue;
    }
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const rawValue = part.slice(idx + 1).trim();
      if (!rawValue) {
        return null;
      }
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }

  return null;
}

async function parseJsonSafe(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function normalizeBackendError(
  status: number,
  payload: unknown,
  fallbackMessage: string,
): NormalizedApiError {
  const data =
    payload && typeof payload === 'object'
      ? (payload as Record<string, unknown>)
      : {};

  const rawFields = Array.isArray(data.errors) ? data.errors : undefined;
  const fields: ValidationFieldError[] | undefined = rawFields
    ?.filter(
      (item): item is { path?: unknown; message?: unknown } =>
        Boolean(item) && typeof item === 'object',
    )
    .map((item) => ({
      path: typeof item.path === 'string' ? item.path : '',
      message:
        typeof item.message === 'string' ? item.message : 'Invalid field value',
    }))
    .filter((item) => item.message.length > 0);

  if (status === 400) {
    return {
      code: 'VALIDATION_ERROR',
      message: 'Please review the highlighted fields and try again.',
      status: 400,
      ...(fields && fields.length > 0 ? { fields } : {}),
    };
  }

  if (status === 401) {
    const backendMessage =
      typeof data.message === 'string' &&
      (data.message === 'Invalid email or password' ||
        data.message.includes('Invalid or expired'))
        ? data.message
        : fallbackMessage;

    return {
      code: 'UNAUTHORIZED',
      message: backendMessage,
      status: 401,
    };
  }

  if (status === 403) {
    const message =
      typeof data.message === 'string' && data.message.length < 160
        ? data.message
        : 'You do not have permission to access this resource.';
    return {
      code: 'FORBIDDEN',
      message,
      status: 403,
    };
  }

  if (status === 409) {
    const message =
      typeof data.message === 'string' &&
      data.message.includes('email already exists')
        ? data.message
        : 'Unable to complete registration with those details.';
    return {
      code: 'CONFLICT',
      message,
      status: 409,
    };
  }

  if (status === 429) {
    return {
      code: 'RATE_LIMITED',
      message:
        'Too many authentication attempts. Please wait a moment and try again.',
      status: 429,
    };
  }

  if (status >= 500) {
    return {
      code: 'BACKEND_UNAVAILABLE',
      message: 'Authentication service is temporarily unavailable.',
      status: 503,
    };
  }

  return {
    code: 'REQUEST_FAILED',
    message: fallbackMessage,
    status,
  };
}

function backendUnavailableResult(): BffResult<ApiErrorEnvelope> {
  return {
    status: 503,
    body: {
      error: {
        code: 'BACKEND_UNAVAILABLE',
        message:
          'Unable to reach the authentication service. Please check your connection and try again.',
        status: 503,
      },
    },
  };
}

function isAuthSuccess(payload: unknown): payload is BackendAuthSuccessResponse {
  if (!payload || typeof payload !== 'object') {
    return false;
  }
  const obj = payload as Record<string, unknown>;
  return (
    typeof obj.accessToken === 'string' &&
    obj.accessToken.length > 0 &&
    Boolean(obj.user && typeof obj.user === 'object') &&
    Boolean(obj.organization && typeof obj.organization === 'object')
  );
}

function isOrgSelectionRequired(
  payload: unknown,
): payload is OrganizationSelectionRequiredResponse {
  if (!payload || typeof payload !== 'object') {
    return false;
  }
  const obj = payload as Record<string, unknown>;
  return (
    obj.requiresOrganizationSelection === true &&
    Array.isArray(obj.organizations)
  );
}

function buildHeadersWithTimeout(timeoutMs: number): AbortSignal {
  return AbortSignal.timeout(timeoutMs);
}

export async function handleRegisterRequest(
  request: Request,
  deps: BffDependencies = {},
): Promise<BffResult<BffAuthSessionResponse | ApiErrorEnvelope>> {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const secure = isProductionEnvironment(env);

  const originError = validateSameOriginRequest(
    request.headers,
    request.url,
    env,
  );
  if (originError) {
    return { status: originError.error.status, body: originError };
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return {
      status: 400,
      body: {
        error: {
          code: 'INVALID_JSON',
          message: 'Invalid JSON request payload.',
          status: 400,
        },
      },
    };
  }

  const parsed = registerSchema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Please review the highlighted fields and try again.',
          status: 400,
          fields: parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
      },
    };
  }

  let response: Response;
  try {
    response = await fetchImpl(`${getServerApiBaseUrl(env)}/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(parsed.data),
      cache: 'no-store',
      signal: buildHeadersWithTimeout(timeoutMs),
    });
  } catch {
    return backendUnavailableResult();
  }

  const payload = await parseJsonSafe(response);
  if (!response.ok) {
    const normalized = normalizeBackendError(
      response.status,
      payload,
      'Unable to complete registration.',
    );
    const retryAfter = response.headers.get('retry-after');
    return {
      status: normalized.status,
      body: { error: normalized },
      ...(retryAfter ? { headers: { 'Retry-After': retryAfter } } : {}),
    };
  }

  if (!isAuthSuccess(payload)) {
    return {
      status: 502,
      body: {
        error: {
          code: 'INVALID_BACKEND_RESPONSE',
          message: 'Authentication service returned an invalid response.',
          status: 502,
        },
      },
    };
  }

  return {
    status: 201,
    body: {
      user: payload.user,
      organization: payload.organization,
    },
    cookie: buildSetSessionCookieOptions(payload.accessToken, secure),
  };
}

export async function handleLoginRequest(
  request: Request,
  deps: BffDependencies = {},
): Promise<
  BffResult<
    | BffAuthSessionResponse
    | OrganizationSelectionRequiredResponse
    | ApiErrorEnvelope
  >
> {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const secure = isProductionEnvironment(env);

  const originError = validateSameOriginRequest(
    request.headers,
    request.url,
    env,
  );
  if (originError) {
    return { status: originError.error.status, body: originError };
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return {
      status: 400,
      body: {
        error: {
          code: 'INVALID_JSON',
          message: 'Invalid JSON request payload.',
          status: 400,
        },
      },
    };
  }

  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Please provide a valid email and password.',
          status: 400,
          fields: parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
      },
    };
  }

  let response: Response;
  try {
    response = await fetchImpl(`${getServerApiBaseUrl(env)}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(parsed.data),
      cache: 'no-store',
      signal: buildHeadersWithTimeout(timeoutMs),
    });
  } catch {
    return backendUnavailableResult();
  }

  const payload = await parseJsonSafe(response);
  if (!response.ok) {
    const normalized = normalizeBackendError(
      response.status,
      payload,
      'Invalid email or password',
    );
    const retryAfter = response.headers.get('retry-after');
    return {
      status: normalized.status,
      body: { error: normalized },
      ...(retryAfter ? { headers: { 'Retry-After': retryAfter } } : {}),
    };
  }

  if (isOrgSelectionRequired(payload)) {
    return {
      status: 200,
      body: {
        requiresOrganizationSelection: true,
        organizations: payload.organizations,
      },
      cookie: buildClearSessionCookieOptions(secure),
    };
  }

  if (!isAuthSuccess(payload)) {
    return {
      status: 502,
      body: {
        error: {
          code: 'INVALID_BACKEND_RESPONSE',
          message: 'Authentication service returned an invalid response.',
          status: 502,
        },
      },
    };
  }

  return {
    status: 200,
    body: {
      user: payload.user,
      organization: payload.organization,
    },
    cookie: buildSetSessionCookieOptions(payload.accessToken, secure),
  };
}

export async function handleLogoutRequest(
  request: Request,
  deps: Pick<BffDependencies, 'env'> = {},
): Promise<BffResult<{ ok: true; sessionCleared: true } | ApiErrorEnvelope>> {
  const env = deps.env ?? process.env;
  const secure = isProductionEnvironment(env);

  const originError = validateSameOriginRequest(
    request.headers,
    request.url,
    env,
  );
  if (originError) {
    return { status: originError.error.status, body: originError };
  }

  // Client-session logout: clears the HttpOnly session cookie.
  // Backend access tokens remain short-lived (15m) stateless JWTs.
  return {
    status: 200,
    body: { ok: true, sessionCleared: true },
    cookie: buildClearSessionCookieOptions(secure),
  };
}

export async function verifySessionTokenWithBackend(
  token: string | null | undefined,
  deps: BffDependencies = {},
): Promise<BffResult<BffAuthSessionResponse | ApiErrorEnvelope>> {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const secure = isProductionEnvironment(env);

  if (!token || !token.trim()) {
    return {
      status: 401,
      body: {
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication is required.',
          status: 401,
        },
      },
    };
  }

  let response: Response;
  try {
    response = await fetchImpl(`${getServerApiBaseUrl(env)}/auth/me`, {
      method: 'GET',
      headers: {
        authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
      signal: buildHeadersWithTimeout(timeoutMs),
    });
  } catch {
    return backendUnavailableResult();
  }

  const payload = await parseJsonSafe(response);
  if (!response.ok) {
    const normalized = normalizeBackendError(
      response.status,
      payload,
      'Your session has expired. Please sign in again.',
    );
    return {
      status: normalized.status,
      body: { error: normalized },
      ...(normalized.status === 401 || normalized.status === 403
        ? { cookie: buildClearSessionCookieOptions(secure) }
        : {}),
    };
  }

  const session =
    payload && typeof payload === 'object'
      ? (payload as Partial<BffAuthSessionResponse>)
      : null;

  if (!session?.user || !session?.organization) {
    return {
      status: 502,
      body: {
        error: {
          code: 'INVALID_BACKEND_RESPONSE',
          message: 'Authentication service returned an invalid session payload.',
          status: 502,
        },
      },
    };
  }

  return {
    status: 200,
    body: {
      user: session.user,
      organization: session.organization,
    },
  };
}

export async function handleMeRequest(
  request: Request,
  deps: BffDependencies = {},
): Promise<BffResult<BffAuthSessionResponse | ApiErrorEnvelope>> {
  const token = extractCookieValue(
    request.headers.get('cookie'),
    SESSION_COOKIE_NAME,
  );
  return verifySessionTokenWithBackend(token, deps);
}

export async function handleHealthRequest(
  deps: BffDependencies = {},
): Promise<BffResult<SystemHealthResponse | ApiErrorEnvelope>> {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  let response: Response;
  try {
    response = await fetchImpl(`${getServerApiBaseUrl(env)}/health`, {
      method: 'GET',
      cache: 'no-store',
      signal: buildHeadersWithTimeout(timeoutMs),
    });
  } catch {
    return backendUnavailableResult();
  }

  const payload = await parseJsonSafe(response);
  if (
    !payload ||
    typeof payload !== 'object' ||
    !('checks' in payload) ||
    !('status' in payload)
  ) {
    return {
      status: 502,
      body: {
        error: {
          code: 'INVALID_HEALTH_RESPONSE',
          message: 'Health endpoint returned an unexpected payload.',
          status: 502,
        },
      },
    };
  }

  return {
    status: response.status,
    body: payload as SystemHealthResponse,
  };
}
