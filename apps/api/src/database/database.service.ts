import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sql } from 'drizzle-orm';
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import {
  DependencyHealthCheck,
  withHealthTimeout,
} from '../common/health.types';
import * as schema from './schema';

const HEALTH_CHECK_TIMEOUT_MS = 2000;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type DatabaseInstance = PostgresJsDatabase<typeof schema>;
export type TenantTransaction = Parameters<
  Parameters<DatabaseInstance['transaction']>[0]
>[0];

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);

  private client: postgres.Sql | null = null;

  private authClient: postgres.Sql | null = null;

  private identityClient: postgres.Sql | null = null;

  public db!: DatabaseInstance;

  /**
   * Dedicated, narrowly scoped credential-lookup connection (`AUTH_DATABASE_URL`,
   * backed by `incidentiq_auth` inheriting `incidentiq_auth_reader`).
   * Falls back to `db` only when `AUTH_DATABASE_URL` is unset in non-production
   * pre-cutover environments.
   */
  public authDb!: DatabaseInstance;

  /**
   * Dedicated identity/signup/membership connection (`IDENTITY_DATABASE_URL`,
   * backed by `incidentiq_identity` inheriting `incidentiq_identity_access`),
   * isolating `users`, `organizations`, and `organization_members` from `incidentiq_app`.
   * Falls back to `db` only when `IDENTITY_DATABASE_URL` is unset in non-production
   * pre-cutover environments.
   */
  public identityDb!: DatabaseInstance;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const connectionString =
      this.configService.get<string>('DATABASE_URL');

    if (!connectionString) {
      throw new Error(
        'DATABASE_URL is missing. Configure it in the root .env file.',
      );
    }

    this.logger.log('Initializing PostgreSQL connection...');

    const client = postgres(connectionString, {
      max: 10,
      idle_timeout: 20,
      connect_timeout: 10,
    });

    const authConnectionString =
      this.configService.get<string>('AUTH_DATABASE_URL');
    const authClient =
      authConnectionString && authConnectionString !== connectionString
        ? postgres(authConnectionString, {
            max: 3,
            idle_timeout: 20,
            connect_timeout: 10,
          })
        : null;

    const identityConnectionString = this.configService.get<string>(
      'IDENTITY_DATABASE_URL',
    );
    const identityClient =
      identityConnectionString && identityConnectionString !== connectionString
        ? postgres(identityConnectionString, {
            max: 5,
            idle_timeout: 20,
            connect_timeout: 10,
          })
        : null;

    try {
      // Force an actual connection and verify PostgreSQL responds.
      await client`SELECT 1 AS connected`;
      if (authClient) {
        await authClient`SELECT 1 AS connected`;
      }
      if (identityClient) {
        await identityClient`SELECT 1 AS connected`;
      }

      this.client = client;
      this.db = drizzle(client, { schema });
      this.authClient = authClient;
      this.authDb = authClient ? drizzle(authClient, { schema }) : this.db;
      this.identityClient = identityClient;
      this.identityDb = identityClient
        ? drizzle(identityClient, { schema })
        : this.db;

      this.logger.log(
        authClient && identityClient
          ? 'PostgreSQL runtime, auth, and identity connections verified successfully.'
          : 'PostgreSQL connection verified successfully.',
      );
    } catch (error) {
      await Promise.allSettled([
        client.end(),
        authClient?.end(),
        identityClient?.end(),
      ]);

      this.logger.error(
        'PostgreSQL connection failed. Check DATABASE_URL and database availability.',
        error instanceof Error ? error.stack : String(error),
      );

      throw new ServiceUnavailableException(
        'Unable to establish the PostgreSQL connection.',
      );
    }
  }

  /**
   * Executes a callback inside a PostgreSQL transaction bound to a transaction-local
   * tenant context (`app.current_organization_id`, is_local = true).
   *
   * Security boundary: Transaction-local GUC settings protect against omitted tenant
   * filters in application code when running under a non-superuser, NOBYPASSRLS role.
   * They are not an unforgeable identity against arbitrary SQL execution under that role.
   */
  async withTenant<T>(
    organizationId: string,
    callback: (tx: TenantTransaction) => Promise<T>,
  ): Promise<T> {
    if (!organizationId || !UUID_REGEX.test(organizationId)) {
      throw new BadRequestException('Invalid organization tenant context');
    }

    if (!this.db) {
      throw new ServiceUnavailableException(
        'PostgreSQL connection is not initialized.',
      );
    }

    return this.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.current_organization_id', ${organizationId}, true)`,
      );

      return callback(tx);
    });
  }

  /**
   * Executes a live bounded SELECT 1 query to verify PostgreSQL availability.
   */
  async checkHealth(): Promise<DependencyHealthCheck> {
    if (!this.client) {
      return {
        status: 'down',
        error: 'PostgreSQL client is not initialized',
      };
    }

    const startTime = performance.now();

    try {
      await withHealthTimeout(
        this.client`SELECT 1 AS healthy`,
        HEALTH_CHECK_TIMEOUT_MS,
        'PostgreSQL health check timed out',
      );

      return {
        status: 'up',
        latencyMs: Math.max(0, Math.round(performance.now() - startTime)),
      };
    } catch {
      this.logger.warn('PostgreSQL live health check failed.');
      return {
        status: 'down',
        error: 'PostgreSQL health check failed',
      };
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([
      this.client ? this.client.end() : Promise.resolve(),
      this.authClient ? this.authClient.end() : Promise.resolve(),
      this.identityClient ? this.identityClient.end() : Promise.resolve(),
    ]);

    if (this.client || this.authClient || this.identityClient) {
      this.client = null;
      this.authClient = null;
      this.identityClient = null;
      this.logger.log('PostgreSQL connections closed.');
    }
  }
}
