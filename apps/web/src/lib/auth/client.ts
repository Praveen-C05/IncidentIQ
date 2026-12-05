import type { LoginInput, RegisterInput } from '@incidentiq/validation';
import type {
  ApiErrorEnvelope,
  BffAuthSessionResponse,
  BffLoginResponse,
  NormalizedApiError,
  SystemHealthResponse,
} from './types';

export class BffClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly fields?: Array<{ path: string; message: string }>;

  constructor(normalized: NormalizedApiError) {
    super(normalized.message);
    this.name = 'BffClientError';
    this.status = normalized.status;
    this.code = normalized.code;
    this.fields = normalized.fields;
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errBody =
      payload && typeof payload === 'object' && 'error' in payload
        ? (payload as ApiErrorEnvelope).error
        : null;

    throw new BffClientError(
      errBody ?? {
        code: 'REQUEST_FAILED',
        message: 'Unexpected response from server.',
        status: response.status,
      },
    );
  }

  return payload as T;
}

export async function bffRegister(
  input: RegisterInput,
): Promise<BffAuthSessionResponse> {
  const response = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(input),
  });

  return parseResponse<BffAuthSessionResponse>(response);
}

export async function bffLogin(input: LoginInput): Promise<BffLoginResponse> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(input),
  });

  return parseResponse<BffLoginResponse>(response);
}

export async function bffLogout(): Promise<void> {
  const response = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
  });

  await parseResponse<{ ok: true }>(response);
}

export async function bffGetMe(): Promise<BffAuthSessionResponse> {
  const response = await fetch('/api/auth/me', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });

  return parseResponse<BffAuthSessionResponse>(response);
}

export async function bffGetHealth(): Promise<SystemHealthResponse> {
  const response = await fetch('/api/health', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  // Note: NestJS /api/v1/health intentionally returns HTTP 503 with valid SystemHealthResponse when Postgres is down.
  if (
    payload &&
    typeof payload === 'object' &&
    'checks' in payload &&
    'status' in payload
  ) {
    return payload as SystemHealthResponse;
  }

  const errBody =
    payload && typeof payload === 'object' && 'error' in payload
      ? (payload as ApiErrorEnvelope).error
      : null;

  throw new BffClientError(
    errBody ?? {
      code: 'HEALTH_UNAVAILABLE',
      message: 'Unable to fetch backend health status.',
      status: response.status,
    },
  );
}
