import type { UserRole } from '@incidentiq/shared';

export const ALLOWED_USER_ROLES: readonly UserRole[] = [
  'ORGANIZATION_OWNER',
  'ORGANIZATION_ADMIN',
  'SRE_RESPONDER',
  'SERVICE_OWNER',
  'VIEWER',
  'PLATFORM_OPERATOR',
] as const;

export interface AuthContext {
  userId: string;
  organizationId: string;
  role: UserRole;
  email: string;
}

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

export interface AuthSuccessResponse {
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

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}
