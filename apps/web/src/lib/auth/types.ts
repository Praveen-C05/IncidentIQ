import type { UserRole } from '@incidentiq/shared';

export interface SafeUser {
  id: string;
  email: string;
  fullName: string;
  isEmailVerified: boolean;
  avatarUrl: string | null;
  createdAt: string;
}

export interface SafeOrganization {
  id: string;
  name: string;
  slug: string;
  plan: string;
  role: UserRole;
}

/**
 * Backend response when login/register issues an access token.
 * The raw JWT is consumed strictly on the Next.js server and never forwarded to browser JS.
 */
export interface BackendAuthSuccessResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
  user: SafeUser;
  organization: SafeOrganization;
}

export interface OrganizationSelectionRequiredResponse {
  requiresOrganizationSelection: true;
  organizations: SafeOrganization[];
}

export interface BffAuthSessionResponse {
  user: SafeUser;
  organization: SafeOrganization;
}

export type BffLoginResponse =
  | BffAuthSessionResponse
  | OrganizationSelectionRequiredResponse;

export interface DependencyHealthCheck {
  status: 'up' | 'down';
  latencyMs?: number;
  error?: string;
}

export interface SystemHealthResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  service: string;
  version: string;
  timestamp: string;
  uptimeSeconds: number;
  checks: {
    api: { status: 'up' };
    postgres: DependencyHealthCheck;
    redis: DependencyHealthCheck;
  };
}

export interface ValidationFieldError {
  path: string;
  message: string;
}

export interface NormalizedApiError {
  code: string;
  message: string;
  status: number;
  fields?: ValidationFieldError[];
}

export interface ApiErrorEnvelope {
  error: NormalizedApiError;
}
