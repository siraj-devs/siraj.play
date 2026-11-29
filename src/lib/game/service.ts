import 'server-only';

import { db, type Tx } from '@/db';
import { pgError, UNIQUE_VIOLATION } from '@/db/errors';
import {
  answers,
  games,
  players,
  type GameRow,
  type PlayerRow,
} from '@/db/schema';
import env from '@/env';
import { signHostLinkToken, type PlayerSession } from '@/lib/auth/tokens';
import {
  LEADERBOARD_BROADCAST_SIZE,
  type GameEvent,
} from '@/lib/realtime/events';
import { publish } from '@/lib/realtime/publish';
import { enqueueResults } from '@/lib/results/outbox';
import { parseAnswerPayload, scoreAnswer } from '@/lib/scoring';
import type { GameSnapshot } from '@/types/game-snapshot';
import { and, eq, ne, sql } from 'drizzle-orm';
import { randomInt, randomUUID } from 'node:crypto';
import { approveAllGuests, approveGuest, declineGuest } from './guests';
import { MAX_PLAYERS_PER_GAME } from './player-status';
import {
  countActivePlayers,
  countAnswers,
  countPendingGuests,
  getGame,
  getStandings,
  listAnswers,
  lockGame,
  toLeaderboardEntry,
} from './queries';
import { buildQuestionOrder } from './shuffle';
import {
  acceptsAnswer,
  canClose,
  nextTransition,
  type Expected,
  type Transition,
} from './state-machine';
import type { ApiErrorCode, Result } from './types';
import { buildReveal, findQuestion, toPublicQuestion } from './views';

export { MAX_PLAYERS_PER_GAME };
export type { Result };

const fail = (error: ApiErrorCode, retryInMs?: number) =>
  ({
    ok: false,
    error,
    ...(retryInMs !== undefined ? { retryInMs } : {}),
  }) as const;

// Create ---------------------------------------------------------------------

const generatePin = () => String(randomInt(100_000, 1_000_000));

/**
 * Creates a game in `lobby`, or returns the game already created for this
 * idempotency key. A reused key with a different body is a conflict.
 */
export async function createGame({
  snapshot,
  idempotencyKey,
  requestHash,
}: {
  snapshot: GameSnapshot;
  idempotencyKey: string;
  requestHash: string;
}): Promise<Result<{ game: GameRow; created: boolean }>> {
  const existing = async (): Promise<Result<{
    game: GameRow;
    created: boolean;
  }> | null> => {
    const [row] = await db
      .select()
      .from(games)
      .where(eq(games.idempotencyKey, idempotencyKey))
      .limit(1);
    if (!row) return null;
    if (row.requestHash !== requestHash) return fail('idempotency_conflict');
    return { ok: true, game: row, created: false };
  };

  const found = await existing();
  if (found) return found;

  const id = randomUUID();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      const [row] = await db
        .insert(games)
        .values({
          id,
          pin: generatePin(),
          status: 'lobby',
          snapshot,
          questionOrder: buildQuestionOrder(snapshot, id),
          requestHash,
          sourceSessionId: snapshot.source.sessionId,
          hostId: snapshot.host.hostId,
          hostDisplayName: snapshot.host.displayName,
          idempotencyKey,
        })
        .onConflictDoNothing({ target: games.idempotencyKey })
        .returning();
      if (row) return { ok: true, game: row, created: true };
      // A concurrent request with the same key won the race.
      const raced = await existing();
      if (raced) return raced;
    } catch (error) {
      const info = pgError(error);
      if (
        info?.code === UNIQUE_VIOLATION &&
        info.constraint === 'games_active_pin_key'
      ) {
        continue;
      }
      throw error;
    }
  }
  throw new Error('Could not allocate a unique PIN');
}

export async function hostUrlFor(
  game: Pick<GameRow, 'id' | 'hostId'>,
): Promise<string> {
  const token = await signHostLinkToken(env.SESSION_SECRET, {
    gameId: game.id,
    hostId: game.hostId,
  });
  return `${env.APP_URL}/host/${game.id}?token=${encodeURIComponent(token)}`;
}

// Players --------------------------------------------------------------------

export async function joinGame(
  pin: string,
  session: PlayerSession,
): Promise<Result<{ gameId: string }>> {
  const [game] = await db
    .select()
    .from(games)
    .where(and(eq(games.pin, pin), ne(games.status, 'finished')))
    .limit(1);
  if (!game) return fail('invalid_pin');

  const [current] = await db
    .select()
    .from(players)
    .where(
      and(
        eq(players.gameId, game.id),
        eq(players.provider, session.provider),
        eq(players.providerUserId, session.providerUserId),
      ),
    )
    .limit(1);
  if (session.provider === 'guest') return fail('forbidden');

  if (current?.status === 'kicked' || current?.kickedAt) return fail('kicked');
  if (current) return { ok: true, gameId: game.id };

  if ((await countActivePlayers(db, game.id)) >= MAX_PLAYERS_PER_GAME) {
    return fail('game_full');
  }

  // Late joins are clean: past questions simply score 0, and the current
  // question can still be answered before its deadline. OAuth players are
  // approved immediately — guests use joinAsGuest instead.
  const [row] = await db
    .insert(players)
    .values({
      gameId: game.id,
      provider: session.provider,
      providerUserId: session.providerUserId,
      displayName: session.displayName,
      avatarUrl: session.avatarUrl,
      status: 'approved',
      requestedAt: sql`now()`,
      decidedAt: sql`now()`,
    })
    .onConflictDoNothing({
      target: [players.gameId, players.provider, players.providerUserId],
    })
    .returning();

  if (row) {
    await publish(game.id, {
      type: 'player_joined',
      player: {
        id: row.id,
        displayName: row.displayName,
        avatarUrl: row.avatarUrl,
        provider: row.provider,
      },
      playerCount: await countActivePlayers(db, game.id),
    });
  }
  return { ok: true, gameId: game.id };
}

export async function findPlayer(
  gameId: string,
  session: PlayerSession,
): Promise<PlayerRow | null> {
  const [row] = await db
    .select()
    .from(players)
    .where(
      and(
        eq(players.gameId, gameId),
        eq(players.provider, session.provider),
        eq(players.providerUserId, session.providerUserId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function submitAnswer({
  gameId,
  player,
  questionId,
  payload: rawPayload,
}: {
  gameId: string;
  player: PlayerRow;
  questionId: string;
  payload: unknown;
}): Promise<Result<{ questionIndex: number }>> {
  if (player.status !== 'approved') return fail('forbidden');

  const result = await db.transaction(async (tx) => {
    // Shared lock: answers run concurrently, but never interleave with a close.
    const [game] = await tx
      .select()
      .from(games)
      .where(eq(games.id, gameId))
      .for('share')
      .limit(1);
    if (!game) return fail('not_found');
    if (
      game.status !== 'question' ||
      !game.questionStartedAt ||
      !game.questionDeadlineAt
    ) {
      return fail('question_closed');
    }
    const question = findQuestion(
      game.snapshot,
      game.questionOrder,
      game.currentQuestionIndex,
    );
    if (!question || question.id !== questionId) return fail('question_closed');

    const now = Date.now();
    if (!acceptsAnswer(now, game.questionDeadlineAt.getTime()))
      return fail('question_closed');

    const parsed = parseAnswerPayload(question, rawPayload);
    if (!parsed.ok) return fail('invalid_answer');

    const elapsedMs = Math.max(0, now - game.questionStartedAt.getTime());
    const { accuracy, points } = scoreAnswer({
      question,
      payload: parsed.payload,
      elapsedMs,
      pointsMode: game.snapshot.settings.pointsMode,
    });

    const [inserted] = await tx
      .insert(answers)
      .values({
        gameId,
        playerId: player.id,
        questionId,
        payload: parsed.payload,
        accuracy,
        points,
        answerTimeMs: Math.min(elapsedMs, question.timeLimitSec * 1000),
        submittedAt: new Date(now),
      })
      .onConflictDoNothing({
        target: [answers.gameId, answers.questionId, answers.playerId],
      })
      .returning({ id: answers.id });
    if (!inserted) return fail('already_answered');

    return {
      ok: true as const,
      questionIndex: game.currentQuestionIndex ?? 0,
      count: await countAnswers(tx, gameId, questionId),
      playerCount: await countActivePlayers(tx, gameId),
    };
  });

  if (!result.ok) return result;
  await publish(gameId, {
    type: 'answer_count',
    questionIndex: result.questionIndex,
    count: result.count,
    playerCount: result.playerCount,
  });
  return { ok: true, questionIndex: result.questionIndex };
}

// Host -----------------------------------------------------------------------

function questionStartedEvent(game: GameRow): GameEvent | null {
  const question = findQuestion(
    game.snapshot,
    game.questionOrder,
    game.currentQuestionIndex,
  );
  if (!question || !game.questionStartedAt || !game.questionDeadlineAt)
    return null;
  return {
    type: 'question_started',
    questionIndex: game.currentQuestionIndex ?? 0,
    questionCount: game.questionOrder.length,
    question: toPublicQuestion(question, game.snapshot, game.id),
    startedAt: game.questionStartedAt.getTime(),
    deadlineAt: game.questionDeadlineAt.getTime(),
    serverTime: Date.now(),
  };
}

async function startQuestion(
  tx: Tx,
  game: GameRow,
  index: number,
  extra: Partial<GameRow> = {},
) {
  const question = findQuestion(game.snapshot, game.questionOrder, index);
  if (!question)
    throw new Error(`Question ${index} missing from game ${game.id}`);
  const now = new Date();
  const [updated] = await tx
    .update(games)
    .set({
      ...extra,
      status: 'question',
      currentQuestionIndex: index,
      questionStartedAt: now,
      questionDeadlineAt: new Date(
        now.getTime() + question.timeLimitSec * 1000,
      ),
    })
    .where(eq(games.id, game.id))
    .returning();
  return updated;
}

async function finishGame(
  tx: Tx,
  game: GameRow,
): Promise<{ events: GameEvent[] }> {
  const finishedAt = new Date();
  const [updated] = await tx
    .update(games)
    .set({ status: 'finished', finishedAt })
    .where(eq(games.id, game.id))
    .returning();
  await enqueueResults(tx, updated, finishedAt);
  const standings = await getStandings(tx, game.id);
  return {
    events: [
      {
        type: 'game_finished',
        entries: standings
          .slice(0, LEADERBOARD_BROADCAST_SIZE)
          .map(toLeaderboardEntry),
      },
    ],
  };
}

async function applyTransition(
  tx: Tx,
  game: GameRow,
  transition: Transition,
): Promise<{ events: GameEvent[]; finished: boolean }> {
  switch (transition.kind) {
    case 'noop':
      return { events: [], finished: false };
    case 'start': {
      const updated = await startQuestion(tx, game, 0, {
        startedAt: new Date(),
      });
      const started = questionStartedEvent(updated);
      return {
        events: [{ type: 'game_started' }, ...(started ? [started] : [])],
        finished: false,
      };
    }
    case 'question': {
      const updated = await startQuestion(tx, game, transition.index);
      const started = questionStartedEvent(updated);
      return { events: started ? [started] : [], finished: false };
    }
    case 'reveal': {
      const question = findQuestion(
        game.snapshot,
        game.questionOrder,
        game.currentQuestionIndex,
      );
      if (!question) throw new Error('No current question');
      await tx
        .update(games)
        .set({ status: 'reveal' })
        .where(eq(games.id, game.id));
      const reveal = buildReveal(
        question,
        await listAnswers(tx, game.id, question.id),
      );
      const questionIndex = game.currentQuestionIndex ?? 0;
      return {
        events: [
          { type: 'question_closed', questionIndex },
          { type: 'reveal', questionIndex, reveal },
        ],
        finished: false,
      };
    }
    case 'leaderboard': {
      await tx
        .update(games)
        .set({ status: 'leaderboard' })
        .where(eq(games.id, game.id));
      const standings = await getStandings(tx, game.id);
      const questionIndex = game.currentQuestionIndex ?? 0;
      return {
        events: [
          {
            type: 'leaderboard',
            questionIndex,
            entries: standings
              .slice(0, LEADERBOARD_BROADCAST_SIZE)
              .map(toLeaderboardEntry),
            isFinal: questionIndex + 1 >= game.questionOrder.length,
          },
        ],
        finished: false,
      };
    }
    case 'finish':
      return { ...(await finishGame(tx, game)), finished: true };
  }
}

export type HostActionInput =
  | { action: 'start'; expected?: Expected }
  | { action: 'close'; expected?: Expected; force?: boolean }
  | { action: 'next'; expected?: Expected }
  | { action: 'end' }
  | { action: 'kick'; playerId: string }
  | { action: 'approve_guest'; playerId: string }
  | { action: 'decline_guest'; playerId: string }
  | { action: 'approve_all_guests' };

/**
 * Runs a host action in one transaction with the game row locked, so
 * concurrent or repeated clicks apply at most once.
 */
export async function hostAction(
  gameId: string,
  input: HostActionInput,
): Promise<Result<{ changed: boolean; finished: boolean }>> {
  if (input.action === 'kick') return kickPlayer(gameId, input.playerId);
  if (input.action === 'approve_guest') {
    const result = await approveGuest(gameId, input.playerId);
    if (!result.ok) return result;
    return { ok: true, changed: result.changed, finished: false };
  }
  if (input.action === 'decline_guest') {
    const result = await declineGuest(gameId, input.playerId);
    if (!result.ok) return result;
    return { ok: true, changed: result.changed, finished: false };
  }
  if (input.action === 'approve_all_guests') {
    const result = await approveAllGuests(gameId);
    if (!result.ok) return result;
    return { ok: true, changed: result.changed, finished: false };
  }

  const result = await db.transaction(async (tx) => {
    const game = await lockGame(tx, gameId);
    if (!game) return fail('not_found');

    const position = {
      status: game.status,
      questionIndex: game.currentQuestionIndex,
      questionCount: game.questionOrder.length,
    };
    const expected = 'expected' in input ? input.expected : undefined;
    const transition = nextTransition(position, input.action, expected);

    if (
      transition.kind === 'start' &&
      (await countActivePlayers(tx, gameId)) === 0
    ) {
      return fail('no_players');
    }

    if (transition.kind === 'reveal' && input.action === 'close') {
      const question = findQuestion(
        game.snapshot,
        game.questionOrder,
        game.currentQuestionIndex,
      );
      const check = canClose({
        now: Date.now(),
        deadline: game.questionDeadlineAt?.getTime() ?? 0,
        answered: question ? await countAnswers(tx, gameId, question.id) : 0,
        players: await countActivePlayers(tx, gameId),
        force: input.force ?? false,
      });
      if (!check.ok) return fail('too_early', check.retryInMs);
    }

    const applied = await applyTransition(tx, game, transition);
    return {
      ok: true as const,
      changed: transition.kind !== 'noop',
      ...applied,
    };
  });

  if (!result.ok) return result;
  await publish(gameId, ...result.events);
  return { ok: true, changed: result.changed, finished: result.finished };
}

async function kickPlayer(
  gameId: string,
  playerId: string,
): Promise<Result<{ changed: boolean; finished: boolean }>> {
  const [kicked] = await db
    .update(players)
    .set({
      status: 'kicked',
      decidedAt: sql`now()`,
      kickedAt: sql`now()`,
    })
    .where(
      and(
        eq(players.id, playerId),
        eq(players.gameId, gameId),
        ne(players.status, 'kicked'),
      ),
    )
    .returning({ id: players.id });
  if (!kicked) {
    const game = await getGame(db, gameId);
    return game
      ? { ok: true, changed: false, finished: false }
      : fail('not_found');
  }
  const [pendingCount, playerCount] = await Promise.all([
    countPendingGuests(db, gameId),
    countActivePlayers(db, gameId),
  ]);
  await publish(
    gameId,
    { type: 'player_left', playerId, playerCount },
    { type: 'join_request_count', count: pendingCount },
  );
  return { ok: true, changed: true, finished: false };
}

/** Finishes games abandoned for more than `olderThanHours` (cleanup cron). */
export async function finishAbandonedGames(
  olderThanHours: number,
): Promise<number> {
  const stale = await db
    .select({ id: games.id })
    .from(games)
    .where(
      and(
        ne(games.status, 'finished'),
        sql`${games.createdAt} < now() - make_interval(hours => ${olderThanHours})`,
      ),
    )
    .limit(50);
  for (const { id } of stale) await hostAction(id, { action: 'end' });
  return stale.length;
}
