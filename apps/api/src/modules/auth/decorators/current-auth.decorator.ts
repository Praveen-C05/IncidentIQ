import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { AuthContext } from '../auth.types';

/**
 * Extracts the verified server-side authentication and tenant context from the request.
 */
export const CurrentAuth = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthContext => {
    const request = ctx.switchToHttp().getRequest<FastifyRequest>();
    if (!request.auth) {
      throw new Error('AuthContext is missing from request');
    }
    return request.auth;
  },
);
