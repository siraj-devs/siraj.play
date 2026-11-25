import { defineConfig } from 'drizzle-kit';

/**
 * Only `drizzle-kit generate` uses this file. Migrations are applied by
 * `scripts/migrate.ts` (`bun run db:migrate` / `bun run db:deploy`).
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  schemaFilter: ['game'],
  migrations: {
    schema: 'game',
    table: '__drizzle_migrations',
  },
});
