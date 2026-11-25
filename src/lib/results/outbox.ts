import 'server-only';

import { db, type DbOrTx } from '@/db';
import { resultsOutbox, type GameRow, type PlayerProvider } from '@/db/schema';
import env from '@/env';
import { getStandings } from '@/lib/game/queries';
import { signedHeaders } from '@/lib/signature';
import { and, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import { nextAttemptDelayMs, type ResultsPayload } from './payload';

/** Called inside the transaction that finishes the game. */
export async function enqueueResults(
  tx: DbOrTx,
  game: GameRow,
  finishedAt: Date,
): Promise<void> {
  const standings = await getStandings(tx, game.id);
  const payload: ResultsPayload = {
    gameId: game.id,
    sessionId: game.snapshot.source.sessionId,
    finishedAt: finishedAt.toISOString(),
    questionCount: game.questionOrder.length,
    players: standings.map((row) => ({
      provider: row.provider as PlayerProvider,
      providerUserId: row.providerUserId,
      displayName: row.displayName,
      rank: row.rank,
      score: row.score,
      correctCount: row.correctCount,
      totalAnswerTimeMs: row.totalAnswerTimeMs,
    })),
  };
  await tx
    .insert(resultsOutbox)
    .values({ gameId: game.id, payload })
    .onConflictDoNothing({ target: resultsOutbox.gameId });
}

/** Lease so two concurrent runs never deliver the same row at once. */
const LEASE_MS = 2 * 60 * 1000;

/**
 * Delivers due outbox rows (optionally only for one game). Safe to call from
 * several places at once: rows are claimed with a lease first, and the HTTP
 * call happens outside any transaction.
 */
export async function deliverPendingResults({
  gameId,
  limit = 10,
}: { gameId?: string; limit?: number } = {}): Promise<{
  delivered: number;
  failed: number;
}> {
  const due = db
    .select({ id: resultsOutbox.id })
    .from(resultsOutbox)
    .where(
      and(
        isNull(resultsOutbox.deliveredAt),
        lte(resultsOutbox.nextAttemptAt, sql`now()`),
        gameId ? eq(resultsOutbox.gameId, gameId) : undefined,
      ),
    )
    .orderBy(resultsOutbox.nextAttemptAt)
    .limit(limit)
    .for('update', { skipLocked: true });

  const claimed = await db
    .update(resultsOutbox)
    .set({
      nextAttemptAt: sql`now() + make_interval(secs => ${LEASE_MS / 1000})`,
      attempts: sql`${resultsOutbox.attempts} + 1`,
    })
    .where(inArray(resultsOutbox.id, due))
    .returning();

  let delivered = 0;
  let failed = 0;
  for (const row of claimed) {
    const rawBody = JSON.stringify(row.payload);
    const url = `${env.BASE_APP_URL.replace(/\/+$/, '')}/api/play/results`;
    if (env.NODE_ENV !== 'production') {
      console.info(`[results] delivering game ${row.gameId} → ${url}`);
      console.dir(row.payload, { depth: null });
    }

    let error: string | null = null;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: signedHeaders(env.PLAY_APP_SHARED_SECRET, rawBody),
        body: rawBody,
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) error = `HTTP ${response.status}`;
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }

    if (error === null) {
      delivered += 1;
      await db
        .update(resultsOutbox)
        .set({ deliveredAt: new Date(), lastError: null })
        .where(eq(resultsOutbox.id, row.id));
    } else {
      failed += 1;
      const delay = nextAttemptDelayMs(row.attempts);
      console.warn(
        `[results] game ${row.gameId} attempt ${row.attempts} failed (${error}); retry in ${Math.round(delay / 1000)}s`,
      );
      await db
        .update(resultsOutbox)
        .set({
          lastError: error.slice(0, 500),
          nextAttemptAt: new Date(Date.now() + delay),
        })
        .where(eq(resultsOutbox.id, row.id));
    }
  }
  return { delivered, failed };
}
