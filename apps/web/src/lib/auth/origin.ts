import type { ApiErrorEnvelope } from './types';

function tryParseOrigin(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function isTrustedProxyEnabled(
  env: Record<string, string | undefined>,
): boolean {
  return env.TRUST_PROXY?.trim().toLowerCase() === 'true';
}

function normalizeProxyProtocol(value: string | undefined): 'http' | 'https' | null {
  const normalized = value?.trim().toLowerCase();
  if (normalized === 'http' || normalized === 'https') {
    return normalized;
  }
  return null;
}

/**
 * Validates the request Origin header on state-changing BFF routes (POST/PUT/PATCH/DELETE)
 * to defend against cross-site request forgery alongside SameSite=Lax cookies.
 */
export function validateSameOriginRequest(
  headers: Headers,
  requestUrl: string,
  env: Record<string, string | undefined> = process.env,
): ApiErrorEnvelope | null {
  const secFetchSite = headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return {
      error: {
        code: 'CSRF_ORIGIN_MISMATCH',
        message: 'Cross-site state-changing requests are not permitted',
        status: 403,
      },
    };
  }

  const originHeader = headers.get('origin');
  const parsedOrigin = tryParseOrigin(originHeader);
  if (!parsedOrigin) {
    return {
      error: {
        code: 'CSRF_ORIGIN_REQUIRED',
        message: 'A valid request Origin header is required',
        status: 403,
      },
    };
  }

  const allowedOrigins = new Set<string>();
  const urlOrigin = tryParseOrigin(requestUrl);
  if (urlOrigin) {
    allowedOrigins.add(urlOrigin);
  }

  const urlProtocol = urlOrigin
    ? new URL(urlOrigin).protocol.replace(':', '')
    : 'http';
  const trustProxy = isTrustedProxyEnabled(env);

  const host = trustProxy
    ? headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
      headers.get('host')?.trim()
    : headers.get('host')?.trim();

  if (host) {
    const forwardedProto = trustProxy
      ? normalizeProxyProtocol(headers.get('x-forwarded-proto')?.split(',')[0])
      : null;
    const protocol = forwardedProto ?? urlProtocol;
    const hostOrigin = tryParseOrigin(`${protocol}://${host}`);
    if (hostOrigin) {
      allowedOrigins.add(hostOrigin);
    }
  }

  const configuredFrontendOrigin = tryParseOrigin(env.FRONTEND_URL);
  if (configuredFrontendOrigin) {
    allowedOrigins.add(configuredFrontendOrigin);
  }

  const configuredAppOrigin = tryParseOrigin(env.APP_URL);
  if (configuredAppOrigin) {
    allowedOrigins.add(configuredAppOrigin);
  }

  if (!allowedOrigins.has(parsedOrigin)) {
    return {
      error: {
        code: 'CSRF_ORIGIN_MISMATCH',
        message: 'Request origin is not permitted',
        status: 403,
      },
    };
  }

  return null;
}
