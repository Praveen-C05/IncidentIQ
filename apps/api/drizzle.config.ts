import { config } from 'dotenv';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// Load root .env or local .env
const rootEnv = resolve(process.cwd(), '../../.env');
const localEnv = resolve(process.cwd(), '.env');

if (existsSync(rootEnv)) {
  config({ path: rootEnv });
} else if (existsSync(localEnv)) {
  config({ path: localEnv });
} else {
  config();
}

// Prefer dedicated migration/owner connection string; fall back to DATABASE_URL only before role split cutover.
const migrationDatabaseUrl =
  process.env.DATABASE_MIGRATION_URL || process.env.DATABASE_URL;

if (!migrationDatabaseUrl) {
  throw new Error(
    'DATABASE_MIGRATION_URL (or DATABASE_URL) is missing. Configure the root .env file before running Drizzle commands.',
  );
}

export default defineConfig({
  schema: './src/database/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: migrationDatabaseUrl,
  },
  strict: true,
  verbose: true,
});
