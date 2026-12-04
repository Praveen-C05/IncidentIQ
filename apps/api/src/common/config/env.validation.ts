import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().positive().default(3001),
    FRONTEND_URL: z.string().url().default('http://localhost:3000'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    AUTH_DATABASE_URL: z.string().min(1).optional(),
    IDENTITY_DATABASE_URL: z.string().min(1).optional(),
    REDIS_URL: z.string().optional(),
    JWT_SECRET: z
      .string()
      .min(32, 'JWT_SECRET must be configured and at least 32 characters long'),
    JWT_EXPIRES_IN: z.string().min(1).default('15m'),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && !env.AUTH_DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AUTH_DATABASE_URL'],
        message: 'AUTH_DATABASE_URL is required in production',
      });
    }
    if (env.NODE_ENV === 'production' && !env.IDENTITY_DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['IDENTITY_DATABASE_URL'],
        message: 'IDENTITY_DATABASE_URL is required in production',
      });
    }
  });

export type ValidatedEnv = z.infer<typeof envSchema>;

/**
 * Validates required environment variables at startup without exposing secret values.
 */
export function validateEnvironment(
  config: Record<string, unknown>,
): ValidatedEnv {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const fields = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Environment validation failed: ${fields}`);
  }
  return result.data;
}
