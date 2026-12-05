const PROTECTED_PREFIXES = ['/dashboard'];
const AUTH_PAGES = ['/login', '/register'];

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isAuthPage(pathname: string): boolean {
  return AUTH_PAGES.some(
    (page) => pathname === page || pathname.startsWith(`${page}/`),
  );
}

const DUMMY_ORIGIN = 'http://incidentiq.local';
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

function hasUnsafePathSegments(value: string): boolean {
  return (
    CONTROL_CHAR_REGEX.test(value) ||
    value.includes('\\') ||
    !value.startsWith('/') ||
    value.startsWith('//')
  );
}

/**
 * Prevents open redirects by allowing only normalized, same-origin relative paths.
 */
export function getSafeRedirectPath(
  candidate: string | null | undefined,
  fallback = '/dashboard',
): string {
  if (!candidate) {
    return fallback;
  }

  const trimmed = candidate.trim();
  if (!trimmed || hasUnsafePathSegments(trimmed)) {
    return fallback;
  }

  // Decode up to two passes on the path portion to catch %5c / %255c / %2f%2f bypasses.
  const pathPart = trimmed.split(/[?#]/, 1)[0] ?? '';
  let decodedPath = pathPart;
  for (let i = 0; i < 2; i++) {
    try {
      const next = decodeURIComponent(decodedPath);
      if (hasUnsafePathSegments(next)) {
        return fallback;
      }
      if (next === decodedPath) {
        break;
      }
      decodedPath = next;
    } catch {
      return fallback;
    }
  }

  try {
    const normalized = new URL(trimmed, DUMMY_ORIGIN);
    if (
      normalized.origin !== DUMMY_ORIGIN ||
      hasUnsafePathSegments(normalized.pathname)
    ) {
      return fallback;
    }
    return `${normalized.pathname}${normalized.search}${normalized.hash}`;
  } catch {
    return fallback;
  }
}

export interface MiddlewareRedirectDecision {
  redirectTo: string | null;
}

/**
 * Navigation-only UX redirect rules.
 * Cookie presence does NOT authorize requests; `(protected)/layout.tsx`
 * verifies every session with `/api/v1/auth/me`.
 */
export function decideMiddlewareRedirect(
  pathname: string,
  searchParams: URLSearchParams,
  hasSessionCookie: boolean,
): MiddlewareRedirectDecision {
  if (isProtectedPath(pathname) && !hasSessionCookie) {
    const safeNext = getSafeRedirectPath(pathname);
    return {
      redirectTo: `/login?next=${encodeURIComponent(safeNext)}`,
    };
  }

  if (
    isAuthPage(pathname) &&
    hasSessionCookie &&
    !searchParams.has('reason')
  ) {
    return { redirectTo: '/dashboard' };
  }

  return { redirectTo: null };
}
