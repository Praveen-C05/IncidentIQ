import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '@incidentiq/shared';

export const ROLES_METADATA_KEY = 'incidentiq_required_roles';

/**
 * Restricts a route to authenticated members holding one of the specified organization roles.
 */
export const Roles = (...roles: UserRole[]) =>
  SetMetadata(ROLES_METADATA_KEY, roles);
