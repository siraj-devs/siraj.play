/**
 * Applies pending Drizzle migrations (./drizzle) to the `game` schema.
 *
 *   bun run db:migrate          local: DATABASE_DIRECT_URL from .env.local
 *   bun run db:deploy [--yes]   remote: DATABASE_DIRECT_URL from .env.production
 *                               (or the shell environment in CI)
 *
 * History lives in game.__drizzle_migrations, never in public or the Supabase
 * CLI history shared with the base app. Use the direct connection (or the
 * session pooler on port 5432, never the transaction pooler) and a privileged
 * role such as `postgres`.
 */
import { parse } from 'dotenv';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { existsSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import postgres from 'postgres';
import { z } from 'zod';

const TARGETS = {
  local: '.env.local',
  remote: '.env.production',
} as const;
type Target = keyof typeof TARGETS;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

function readTarget(): Target {
  const target = process.argv[2];
  if (target === 'local' || target === 'remote') return target;
  fail('Usage: bun scripts/migrate.ts <local|remote> [--yes]');
}

function loadDirectUrl(target: Target): { url: string; source: string } {
  const file = TARGETS[target];
  const fromFile = existsSync(file) ? parse(readFileSync(file)) : {};
  const raw = fromFile.DATABASE_DIRECT_URL ?? process.env.DATABASE_DIRECT_URL;
  const source = fromFile.DATABASE_DIRECT_URL ? file : 'shell environment';

  const result = z
    .object({
      DATABASE_DIRECT_URL: z
        .url({ protocol: /^postgres(ql)?$/ })
        .describe('postgresql:// connection string'),
    })
    .safeParse({ DATABASE_DIRECT_URL: raw });

  if (!result.success) {
    fail(
      `DATABASE_DIRECT_URL is missing or invalid.\n` +
        `  Expected a postgresql:// URL in ${file}` +
        (target === 'remote' ? ' or in the shell environment.' : '.') +
        `\n  ${z.prettifyError(result.error).replaceAll('\n', '\n  ')}`,
    );
  }
  return { url: result.data.DATABASE_DIRECT_URL, source };
}

function describe(url: URL): string {
  const database = url.pathname.replace(/^\//, '') || 'postgres';
  const user = decodeURIComponent(url.username) || '(default user)';
  return `${user}@${url.hostname}:${url.port || '5432'}/${database}`;
}

async function confirm(question: string): Promise<boolean> {
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(question);
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

async function main() {
  const target = readTarget();
  const yes = process.argv.includes('--yes');
  const { url, source } = loadDirectUrl(target);
  const parsed = new URL(url);
  const isLocalHost = LOCAL_HOSTS.has(parsed.hostname);

  if (parsed.port === '6543') {
    fail(
      'DATABASE_DIRECT_URL uses the transaction pooler (port 6543). ' +
        'Migrations need the direct connection or the session pooler (port 5432).',
    );
  }

  console.log(`Target: ${target} (${describe(parsed)}) from ${source}`);

  const needsConfirmation =
    target === 'remote' || (target === 'local' && !isLocalHost);
  if (needsConfirmation && !yes) {
    const ok = await confirm(
      `Apply pending migrations to ${parsed.hostname}? [y/N] `,
    );
    if (!ok) {
      fail(
        process.stdin.isTTY
          ? 'Aborted.'
          : 'Refusing to run without confirmation. Pass --yes in non-interactive shells.',
      );
    }
  }

  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(client), {
      migrationsFolder: './drizzle',
      migrationsSchema: 'game',
      migrationsTable: '__drizzle_migrations',
    });
    console.log('✔ Migrations applied.');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    fail(
      `Migration failed: ${message.replaceAll(url, '<DATABASE_DIRECT_URL>')}`,
    );
  } finally {
    await client.end({ timeout: 5 });
  }
}

void main();
