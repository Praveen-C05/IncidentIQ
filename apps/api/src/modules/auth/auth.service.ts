import { randomBytes } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { UserRole } from '@incidentiq/shared';
import type { LoginInput, RegisterInput } from '@incidentiq/validation';
import argon2 from 'argon2';
import { and, asc, eq, sql } from 'drizzle-orm';
import { jwtVerify, SignJWT } from 'jose';
import { DatabaseService } from '../../database/database.service';
import {
  organizationMembers,
  organizations,
  users,
} from '../../database/schema';
import {
  ALLOWED_USER_ROLES,
  AuthContext,
  AuthSuccessResponse,
  OrganizationSelectionRequiredResponse,
  SafeOrganization,
  SafeUser,
} from './auth.types';

const JWT_ISSUER = 'incidentiq-api';
const JWT_AUDIENCE = 'incidentiq-web';
const MIN_JWT_SECRET_BYTES = 32;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface VerifiedAccessToken {
  userId: string;
  organizationId: string;
  email?: string;
}

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  private secretKey!: Uint8Array;
  private jwtExpiresIn = '15m';
  private dummyPasswordHash!: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly databaseService: DatabaseService,
  ) {}

  async onModuleInit(): Promise<void> {
    const jwtSecret = this.configService.get<string>('JWT_SECRET');

    if (
      !jwtSecret ||
      Buffer.byteLength(jwtSecret, 'utf8') < MIN_JWT_SECRET_BYTES
    ) {
      throw new Error(
        `JWT_SECRET is missing or shorter than ${MIN_JWT_SECRET_BYTES} bytes.`,
      );
    }

    this.jwtExpiresIn =
      this.configService.get<string>('JWT_EXPIRES_IN') || '15m';
    this.secretKey = new TextEncoder().encode(jwtSecret);

    // Pre-compute a dummy Argon2id hash so unknown-email login checks spend comparable CPU/memory time.
    this.dummyPasswordHash = await this.hashPassword(
      randomBytes(32).toString('hex'),
    );
  }

  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, { type: argon2.argon2id });
  }

  async verifyPassword(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  async signAccessToken(payload: {
    userId: string;
    organizationId: string;
    email: string;
  }): Promise<string> {
    return new SignJWT({
      orgId: payload.organizationId,
      email: payload.email,
      tokenType: 'access',
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(payload.userId)
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(this.jwtExpiresIn)
      .sign(this.secretKey);
  }

  async verifyAccessToken(token: string): Promise<VerifiedAccessToken> {
    try {
      const { payload } = await jwtVerify(token, this.secretKey, {
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });

      const userId = payload.sub;
      const organizationId = payload.orgId;
      const tokenType = payload.tokenType;

      if (
        typeof userId !== 'string' ||
        !UUID_REGEX.test(userId) ||
        typeof organizationId !== 'string' ||
        !UUID_REGEX.test(organizationId) ||
        tokenType !== 'access' ||
        typeof payload.exp !== 'number'
      ) {
        throw new UnauthorizedException('Invalid authentication token claims');
      }

      return {
        userId,
        organizationId,
        email: typeof payload.email === 'string' ? payload.email : undefined,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException(
        'Invalid or expired authentication token',
      );
    }
  }

  /**
   * Registers a user, creates an initial organization, and assigns ORGANIZATION_OWNER
   * membership within one PostgreSQL transaction.
   */
  async register(input: RegisterInput): Promise<AuthSuccessResponse> {
    const email = input.email.trim().toLowerCase();
    const passwordHash = await this.hashPassword(input.password);
    const baseSlug = this.toSlug(input.organizationName);
    const ownerRole: UserRole = 'ORGANIZATION_OWNER';

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const created = await this.databaseService.identityDb.transaction(
          async (tx) => {
            const [userRow] = await tx.execute<{
              id: string;
              email: string;
              full_name: string;
              is_email_verified: boolean;
              avatar_url: string | null;
              created_at: Date | string;
            }>(sql`
              INSERT INTO public.users (email, password_hash, full_name)
              VALUES (${email}, ${passwordHash}, ${input.fullName.trim()})
              RETURNING id, email, full_name, is_email_verified, avatar_url, created_at
            `);

            const createdUser = {
              id: userRow.id,
              email: userRow.email,
              fullName: userRow.full_name,
              isEmailVerified: userRow.is_email_verified,
              avatarUrl: userRow.avatar_url,
              createdAt:
                userRow.created_at instanceof Date
                  ? userRow.created_at
                  : new Date(userRow.created_at),
            };

            let candidateSlug =
              attempt === 0
                ? baseSlug
                : `${baseSlug}-${randomBytes(3).toString('hex')}`;

            if (attempt === 0) {
              const [existingOrg] = await tx
                .select({ id: organizations.id })
                .from(organizations)
                .where(eq(organizations.slug, candidateSlug))
                .limit(1);

              if (existingOrg) {
                candidateSlug = `${baseSlug}-${randomBytes(3).toString('hex')}`;
              }
            }

            const [createdOrg] = await tx.execute<{
              id: string;
              name: string;
              slug: string;
              plan: string;
            }>(sql`
              INSERT INTO public.organizations (name, slug, plan)
              VALUES (${input.organizationName.trim()}, ${candidateSlug}, ${'FREE'})
              RETURNING id, name, slug, plan
            `);

            await tx.execute(sql`
              INSERT INTO public.organization_members (organization_id, user_id, role)
              VALUES (${createdOrg.id}, ${createdUser.id}, ${ownerRole})
            `);

            return { createdUser, createdOrg };
          },
        );

        const accessToken = await this.signAccessToken({
          userId: created.createdUser.id,
          organizationId: created.createdOrg.id,
          email: created.createdUser.email,
        });

        return {
          accessToken,
          tokenType: 'Bearer',
          expiresIn: this.jwtExpiresIn,
          user: this.toSafeUser(created.createdUser),
          organization: this.toSafeOrganization(created.createdOrg, ownerRole),
        };
      } catch (error) {
        if (this.isPostgresUniqueViolation(error)) {
          const constraint = this.getPostgresConstraintName(error);
          if (constraint === 'organizations_slug_unique' && attempt < 2) {
            continue;
          }
          if (constraint === 'users_email_unique') {
            throw new ConflictException(
              'An account with this email already exists',
            );
          }
          throw new ConflictException(
            'Unable to complete organization registration',
          );
        }
        throw error;
      }
    }

    throw new ConflictException('Unable to complete registration');
  }

  /**
   * Authenticates credentials via Argon2id and resolves organization selection rules.
   */
  async login(
    input: LoginInput,
  ): Promise<AuthSuccessResponse | OrganizationSelectionRequiredResponse> {
    const email = input.email.trim().toLowerCase();

    // Credential hash lookup runs exclusively on the dedicated authDb connection
    // (`incidentiq_auth` -> `incidentiq_auth_reader`), isolated from `incidentiq_app`.
    const [userRecord] = await this.databaseService.authDb
      .select({
        id: users.id,
        email: users.email,
        passwordHash: users.passwordHash,
        fullName: users.fullName,
        isEmailVerified: users.isEmailVerified,
        avatarUrl: users.avatarUrl,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!userRecord) {
      await this.verifyPassword(this.dummyPasswordHash, input.password);
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await this.verifyPassword(
      userRecord.passwordHash,
      input.password,
    );

    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const memberships = await this.databaseService.identityDb
      .select({
        organizationId: organizations.id,
        organizationName: organizations.name,
        organizationSlug: organizations.slug,
        organizationPlan: organizations.plan,
        role: organizationMembers.role,
      })
      .from(organizationMembers)
      .innerJoin(
        organizations,
        eq(organizationMembers.organizationId, organizations.id),
      )
      .where(eq(organizationMembers.userId, userRecord.id))
      .orderBy(asc(organizationMembers.createdAt));

    if (memberships.length === 0) {
      throw new ForbiddenException(
        'No active organization membership found for this account',
      );
    }

    const safeOrganizations: SafeOrganization[] = memberships.map((m) => ({
      id: m.organizationId,
      name: m.organizationName,
      slug: m.organizationSlug,
      plan: m.organizationPlan,
      role: this.normalizeRole(m.role),
    }));

    let selectedOrg: SafeOrganization | undefined;

    if (input.organizationId) {
      selectedOrg = safeOrganizations.find(
        (org) => org.id === input.organizationId,
      );
      if (!selectedOrg) {
        throw new ForbiddenException(
          'User is not a member of the requested organization',
        );
      }
    } else if (safeOrganizations.length === 1) {
      selectedOrg = safeOrganizations[0];
    } else {
      return {
        requiresOrganizationSelection: true,
        organizations: safeOrganizations,
      };
    }

    const accessToken = await this.signAccessToken({
      userId: userRecord.id,
      organizationId: selectedOrg.id,
      email: userRecord.email,
    });

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: this.jwtExpiresIn,
      user: this.toSafeUser(userRecord),
      organization: selectedOrg,
    };
  }

  /**
   * Resolves live user and organization membership context from PostgreSQL for TenantAuthGuard.
   */
  async resolveAuthContext(
    userId: string,
    organizationId: string,
  ): Promise<AuthContext> {
    const [userRow] = await this.databaseService.identityDb
      .select({
        id: users.id,
        email: users.email,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!userRow) {
      throw new UnauthorizedException('Authenticated user not found');
    }

    const [membershipRow] = await this.databaseService.identityDb
      .select({
        organizationId: organizationMembers.organizationId,
        role: organizationMembers.role,
      })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.userId, userId),
          eq(organizationMembers.organizationId, organizationId),
        ),
      )
      .limit(1);

    if (!membershipRow) {
      throw new ForbiddenException(
        'Organization membership is missing or no longer active',
      );
    }

    return {
      userId: userRow.id,
      organizationId: membershipRow.organizationId,
      role: this.normalizeRole(membershipRow.role),
      email: userRow.email,
    };
  }

  /**
   * Returns safe authenticated user and active organization metadata without sensitive fields.
   */
  async getMe(auth: AuthContext): Promise<{
    user: SafeUser;
    organization: SafeOrganization;
  }> {
    const [row] = await this.databaseService.identityDb
      .select({
        userId: users.id,
        email: users.email,
        fullName: users.fullName,
        isEmailVerified: users.isEmailVerified,
        avatarUrl: users.avatarUrl,
        createdAt: users.createdAt,
        organizationId: organizations.id,
        organizationName: organizations.name,
        organizationSlug: organizations.slug,
        organizationPlan: organizations.plan,
        role: organizationMembers.role,
      })
      .from(organizationMembers)
      .innerJoin(users, eq(organizationMembers.userId, users.id))
      .innerJoin(
        organizations,
        eq(organizationMembers.organizationId, organizations.id),
      )
      .where(
        and(
          eq(organizationMembers.userId, auth.userId),
          eq(organizationMembers.organizationId, auth.organizationId),
        ),
      )
      .limit(1);

    if (!row) {
      throw new ForbiddenException(
        'Organization membership is missing or no longer active',
      );
    }

    return {
      user: {
        id: row.userId,
        email: row.email,
        fullName: row.fullName,
        isEmailVerified: row.isEmailVerified,
        avatarUrl: row.avatarUrl,
        createdAt: row.createdAt.toISOString(),
      },
      organization: {
        id: row.organizationId,
        name: row.organizationName,
        slug: row.organizationSlug,
        plan: row.organizationPlan,
        role: this.normalizeRole(row.role),
      },
    };
  }

  private toSafeUser(user: {
    id: string;
    email: string;
    fullName: string;
    isEmailVerified: boolean;
    avatarUrl: string | null;
    createdAt: Date;
  }): SafeUser {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      isEmailVerified: user.isEmailVerified,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt.toISOString(),
    };
  }

  private toSafeOrganization(
    org: {
      id: string;
      name: string;
      slug: string;
      plan: string;
    },
    role: UserRole,
  ): SafeOrganization {
    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      plan: org.plan,
      role,
    };
  }

  private normalizeRole(role: string): UserRole {
    if ((ALLOWED_USER_ROLES as readonly string[]).includes(role)) {
      return role as UserRole;
    }
    this.logger.warn('Encountered unrecognized role value in database.');
    throw new ForbiddenException('Invalid organization role configuration');
  }

  private toSlug(name: string): string {
    const slug = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 200);

    return slug || 'org';
  }

  private isPostgresUniqueViolation(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }
    const err = error as { code?: unknown; cause?: { code?: unknown } };
    return err.code === '23505' || err.cause?.code === '23505';
  }

  private getPostgresConstraintName(error: unknown): string | undefined {
    if (!error || typeof error !== 'object') {
      return undefined;
    }
    const err = error as {
      constraint_name?: unknown;
      constraint?: unknown;
      cause?: { constraint_name?: unknown; constraint?: unknown };
    };
    const candidate =
      err.constraint_name ??
      err.constraint ??
      err.cause?.constraint_name ??
      err.cause?.constraint;
    return typeof candidate === 'string' ? candidate : undefined;
  }
}
