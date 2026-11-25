import 'server-only';

import { db } from '@/db';
import { sql } from 'drizzle-orm';

/**
 * Fixed-window counter in game.rate_limits. Returns true when the call is
 * allowed. Works across serverless instances because the DB holds the count.
 */
export async function rateLimit(
  key: string,
  { limit, windowSec }: { limit: number; windowSec: number },
): Promise<boolean> {
  const rows = await db.execute<{ count: number }>(sql`
    insert into game.rate_limits as rl (key, window_start, count)
    values (${key}, now(), 1)
    on conflict (key) do update set
      count = case
        when rl.window_start < now() - make_interval(secs => ${windowSec}) then 1
        else rl.count + 1
      end,
      window_start = case
        when rl.window_start < now() - make_interval(secs => ${windowSec}) then now()
        else rl.window_start
      end
    returning count
  `);
  return Number(rows[0]?.count ?? 0) <= limit;
}
