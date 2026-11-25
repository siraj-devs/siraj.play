import { db } from '@/db';
import { games, rateLimits, resultsOutbox } from '@/db/schema';
import { finishAbandonedGames } from '@/lib/game/service';
import { apiError, apiOk, isCronAuthorized } from '@/lib/http';
import { and, eq, isNull, lt, sql } from 'drizzle-orm';

const RETENTION_DAYS = 30;
const ABANDONED_AFTER_HOURS = 24;

/**
 * - finishes games left open for a day (their results get queued)
 * - deletes games (players and answers cascade) finished more than 30 days
 *   ago, but only once their results were delivered
 * - drops stale rate limit windows
 */
export async function POST(request: Request) {
  if (!isCronAuthorized(request)) return apiError('unauthenticated');

  const finished = await finishAbandonedGames(ABANDONED_AFTER_HOURS);

  const undelivered = db
    .select({ one: sql`1` })
    .from(resultsOutbox)
    .where(
      and(
        eq(resultsOutbox.gameId, games.id),
        isNull(resultsOutbox.deliveredAt),
      ),
    );

  const deleted = await db
    .delete(games)
    .where(
      and(
        eq(games.status, 'finished'),
        lt(
          games.finishedAt,
          sql`now() - make_interval(days => ${RETENTION_DAYS})`,
        ),
        sql`not exists (${undelivered})`,
      ),
    )
    .returning({ id: games.id });

  await db
    .delete(rateLimits)
    .where(lt(rateLimits.windowStart, sql`now() - interval '1 day'`));

  return apiOk({ finishedAbandoned: finished, deletedGames: deleted.length });
}

export const GET = POST;
