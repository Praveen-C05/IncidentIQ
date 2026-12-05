const DEFAULT_DEV_API_URL = 'http://localhost:3001/api/v1';

/**
 * Resolves the server-only backend API base URL.
 * Never reads or exposes NEXT_PUBLIC_* configuration.
 */
export function getServerApiBaseUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  const configured = env.API_URL?.trim();

  if (configured) {
    return configured.replace(/\/+$/, '');
  }

  if (env.NODE_ENV === 'production') {
    throw new Error('Server environment variable API_URL must be configured in production.');
  }

  return DEFAULT_DEV_API_URL;
}

export function isProductionEnvironment(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.NODE_ENV === 'production';
}
