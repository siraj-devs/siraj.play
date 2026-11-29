import 'server-only';

import { db } from '@/db';
import { answers, type GameRow, type PlayerRow } from '@/db/schema';
import { getHostSession, getPlayerSession } from '@/lib/auth/session';
import { LEADERBOARD_BROADCAST_SIZE } from '@/lib/realtime/events';
import { and, eq } from 'drizzle-orm';
import { expireStalePending } from './guests';
import {
  countActivePlayers,
  countAnswers,
  countPendingGuests,
  getGame,
  getStandings,
  listActivePlayers,
  listAnswers,
  toLeaderboardEntry,
} from './queries';
import { findPlayer } from './service';
import type { ApiErrorCode, GameStateView } from './types';
import { buildReveal, findQuestion, toPublicQuestion } from './views';

export type Viewer = { role: 'host' } | { role: 'player'; player: PlayerRow };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID.test(value);

/**
 * Who is looking at this game: the host (host cookie for this game) or a
 * joined player (session cookie). Host wins if both exist.
 * Pending/declined guests may still load state to wait or see the decline.
 * Kicked players are rejected.
 */
export async function resolveViewer(
  gameId: string,
): Promise<
  | { ok: true; game: GameRow; viewer: Viewer }
  | { ok: false; error: ApiErrorCode }
> {
  if (!isUuid(gameId)) return { ok: false, error: 'not_found' };
  const [host, session] = await Promise.all([
    getHostSession(gameId),
    getPlayerSession(),
  ]);
  if (!host && !session) return { ok: false, error: 'unauthenticated' };

  const game = await getGame(db, gameId);
  if (!game) return { ok: false, error: 'not_found' };
  if (host && host.hostId === game.hostId)
    return { ok: true, game, viewer: { role: 'host' } };
  if (!session) return { ok: false, error: 'unauthenticated' };

  // Guest sessions are scoped to one game.
  if (session.provider === 'guest' && session.gameId !== gameId) {
    return { ok: false, error: 'forbidden' };
  }

  const player = await findPlayer(gameId, session);
  if (!player) return { ok: false, error: 'forbidden' };

  if (player.status === 'pending') {
    await expireStalePending(gameId);
    const refreshed = await findPlayer(gameId, session);
    if (!refreshed) return { ok: false, error: 'forbidden' };
    if (refreshed.status === 'declined')
      return { ok: true, game, viewer: { role: 'player', player: refreshed } };
    if (refreshed.status === 'kicked') return { ok: false, error: 'kicked' };
    return { ok: true, game, viewer: { role: 'player', player: refreshed } };
  }

  if (player.status === 'kicked' || player.kickedAt)
    return { ok: false, error: 'kicked' };
  if (player.status === 'declined')
    return { ok: true, game, viewer: { role: 'player', player } };

  return { ok: true, game, viewer: { role: 'player', player } };
}

/** Role-aware snapshot of the game. Players never see answers before reveal. */
export async function buildStateView(
  game: GameRow,
  viewer: Viewer,
): Promise<GameStateView> {
  const isHost = viewer.role === 'host';
  const question = findQuestion(
    game.snapshot,
    game.questionOrder,
    game.currentQuestionIndex,
  );
  const showQuestion =
    question && game.status !== 'lobby' && game.status !== 'finished';

  const [playerCount, answerCount, playerList, pendingGuestCount] =
    await Promise.all([
      countActivePlayers(db, game.id),
      question && game.status !== 'lobby'
        ? countAnswers(db, game.id, question.id)
        : 0,
      isHost ? listActivePlayers(db, game.id) : [],
      isHost ? countPendingGuests(db, game.id) : 0,
    ]);

  const reveal =
    question && game.status === 'reveal'
      ? buildReveal(question, await listAnswers(db, game.id, question.id))
      : null;

  const needsStandings =
    game.status === 'leaderboard' ||
    game.status === 'finished' ||
    (!isHost && game.status === 'reveal');
  const standings = needsStandings ? await getStandings(db, game.id) : [];
  const leaderboard =
    game.status === 'leaderboard' || game.status === 'finished'
      ? standings.slice(0, LEADERBOARD_BROADCAST_SIZE).map(toLeaderboardEntry)
      : null;

  let me: GameStateView['me'] = null;
  if (viewer.role === 'player') {
    const { player } = viewer;
    const approved = player.status === 'approved';
    const [mine] =
      approved && question
        ? await db
            .select({ accuracy: answers.accuracy, points: answers.points })
            .from(answers)
            .where(
              and(
                eq(answers.gameId, game.id),
                eq(answers.questionId, question.id),
                eq(answers.playerId, player.id),
              ),
            )
            .limit(1)
        : [];
    const showResult =
      approved && (game.status === 'reveal' || game.status === 'leaderboard');
    const standing = approved
      ? standings.find((row) => row.id === player.id)
      : undefined;
    me = {
      playerId: player.id,
      displayName: player.displayName,
      avatarUrl: player.avatarUrl,
      provider: player.provider,
      status: player.status,
      answeredCurrent: Boolean(mine) && game.status === 'question',
      lastResult:
        showResult && question
          ? mine
            ? {
                answered: true,
                accuracy: mine.accuracy,
                points: mine.points,
                correct: mine.accuracy >= 1,
              }
            : { answered: false, accuracy: 0, points: 0, correct: false }
          : null,
      score: standing?.score ?? 0,
      rank: standing?.rank ?? null,
    };
  }

  return {
    role: viewer.role,
    serverTime: Date.now(),
    gameId: game.id,
    title: game.snapshot.title,
    status: game.status,
    pin: isHost && game.status !== 'finished' ? game.pin : null,
    questionIndex: game.currentQuestionIndex,
    questionCount: game.questionOrder.length,
    question: showQuestion
      ? toPublicQuestion(question, game.snapshot, game.id)
      : null,
    questionStartedAt: showQuestion
      ? (game.questionStartedAt?.getTime() ?? null)
      : null,
    questionDeadlineAt: showQuestion
      ? (game.questionDeadlineAt?.getTime() ?? null)
      : null,
    answerCount,
    playerCount,
    pendingGuestCount,
    players: playerList,
    reveal,
    leaderboard,
    me,
  };
}
