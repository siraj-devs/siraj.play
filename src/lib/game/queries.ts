import 'server-only';

import type { DbOrTx } from '@/db';
import { answers, games, players, type GameRow } from '@/db/schema';
import { rankLeaderboard, type RankedEntry } from '@/lib/scoring';
import { and, asc, count, eq, isNull, sql } from 'drizzle-orm';
import type { LeaderboardEntry, PublicPlayer } from './types';

export async function getGame(
  db: DbOrTx,
  gameId: string,
): Promise<GameRow | null> {
  const [game] = await db
    .select()
    .from(games)
    .where(eq(games.id, gameId))
    .limit(1);
  return game ?? null;
}

export async function lockGame(
  db: DbOrTx,
  gameId: string,
): Promise<GameRow | null> {
  const [game] = await db
    .select()
    .from(games)
    .where(eq(games.id, gameId))
    .for('update')
    .limit(1);
  return game ?? null;
}

const activePlayer = (gameId: string) =>
  and(eq(players.gameId, gameId), isNull(players.kickedAt));

export async function countActivePlayers(
  db: DbOrTx,
  gameId: string,
): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(players)
    .where(activePlayer(gameId));
  return row?.value ?? 0;
}

export async function listActivePlayers(
  db: DbOrTx,
  gameId: string,
): Promise<PublicPlayer[]> {
  return db
    .select({
      id: players.id,
      displayName: players.displayName,
      avatarUrl: players.avatarUrl,
    })
    .from(players)
    .where(activePlayer(gameId))
    .orderBy(asc(players.joinedAt));
}

/** Answers from active (not kicked) players for one question. */
export async function countAnswers(
  db: DbOrTx,
  gameId: string,
  questionId: string,
): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(answers)
    .innerJoin(players, eq(players.id, answers.playerId))
    .where(
      and(
        eq(answers.gameId, gameId),
        eq(answers.questionId, questionId),
        isNull(players.kickedAt),
      ),
    );
  return row?.value ?? 0;
}

export async function listAnswers(
  db: DbOrTx,
  gameId: string,
  questionId: string,
) {
  return db
    .select({ payload: answers.payload, accuracy: answers.accuracy })
    .from(answers)
    .innerJoin(players, eq(players.id, answers.playerId))
    .where(
      and(
        eq(answers.gameId, gameId),
        eq(answers.questionId, questionId),
        isNull(players.kickedAt),
      ),
    );
}

export type StandingRow = RankedEntry<
  LeaderboardEntry & { provider: string; providerUserId: string }
>;

/** Full ranked standings of active players. */
export async function getStandings(
  db: DbOrTx,
  gameId: string,
): Promise<StandingRow[]> {
  const rows = await db
    .select({
      id: players.id,
      displayName: players.displayName,
      avatarUrl: players.avatarUrl,
      provider: players.provider,
      providerUserId: players.providerUserId,
      score: sql<number>`coalesce(sum(${answers.points}), 0)::int`,
      correctCount: sql<number>`(count(${answers.id}) filter (where ${answers.accuracy} >= 1))::int`,
      totalAnswerTimeMs: sql<number>`coalesce(sum(${answers.answerTimeMs}), 0)::int`,
    })
    .from(players)
    .leftJoin(answers, eq(answers.playerId, players.id))
    .where(activePlayer(gameId))
    .groupBy(players.id);

  return rankLeaderboard(
    rows.map((row) => ({
      ...row,
      score: Number(row.score),
      correctCount: Number(row.correctCount),
      totalAnswerTimeMs: Number(row.totalAnswerTimeMs),
      rank: 0,
    })),
  );
}

export const toLeaderboardEntry = (row: StandingRow): LeaderboardEntry => ({
  id: row.id,
  displayName: row.displayName,
  avatarUrl: row.avatarUrl,
  rank: row.rank,
  score: row.score,
  correctCount: row.correctCount,
  totalAnswerTimeMs: row.totalAnswerTimeMs,
});
