import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { AuthService } from '../auth.service';

@Injectable()
export class TenantAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const token = this.extractBearerToken(request.headers.authorization);

    if (!token) {
      throw new UnauthorizedException(
        'Missing or invalid authorization header',
      );
    }

    const verified = await this.authService.verifyAccessToken(token);

    // Always resolve membership and live role from PostgreSQL rather than trusting request body/query.
    const authContext = await this.authService.resolveAuthContext(
      verified.userId,
      verified.organizationId,
    );

    request.auth = authContext;
    return true;
  }

  private extractBearerToken(authorizationHeader?: string): string | null {
    if (!authorizationHeader) {
      return null;
    }

    const [scheme, token, ...extra] = authorizationHeader.trim().split(/\s+/);
    if (
      !scheme ||
      scheme.toLowerCase() !== 'bearer' ||
      !token ||
      extra.length > 0
    ) {
      return null;
    }

    return token;
  }
}
