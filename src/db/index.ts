import 'server-only';

import env from '@/env';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

const globalForDb = globalThis as typeof globalThis & {
  __gameSql?: ReturnType<typeof postgres>;
};

/**
 * Runtime connection as `game_app` through the Supavisor pooler. Transaction
 * mode needs `prepare: false`. Supavisor on port 6543 needs `max_pipeline: 1`
 * because pipelined queries never get a response. `query_timeout` makes a
 * silent pooler fail the request instead of holding it until Vercel times out.
 */
const client =
  globalForDb.__gameSql ??
  postgres(env.DATABASE_URL, {
    prepare: false,
    max_pipeline: 1,
    query_timeout: 10,
    max: env.NODE_ENV === 'production' ? 5 : 3,
    idle_timeout: 20,
    onnotice: () => {},
  });

if (env.NODE_ENV !== 'production') globalForDb.__gameSql = client;

export const db = drizzle(client, { schema });
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type DbOrTx = Db | Tx;
