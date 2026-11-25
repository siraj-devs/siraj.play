import type { GameStatus } from './types';

/**
 * lobby → question → reveal → leaderboard → question → … → finished
 * `end` is allowed from any non-finished state.
 */
export type HostAction = 'start' | 'close' | 'next' | 'end' | 'kick';

export type Transition =
  | { kind: 'start' }
  | { kind: 'reveal' }
  | { kind: 'leaderboard' }
  | { kind: 'question'; index: number }
  | { kind: 'finish' }
  | { kind: 'noop' };

/** The client's view of where the game is, used to make actions idempotent. */
export type Expected = { status: GameStatus; questionIndex: number | null };

type GamePosition = {
  status: GameStatus;
  questionIndex: number | null;
  questionCount: number;
};

const matches = (game: GamePosition, expected: Expected | undefined) =>
  !expected ||
  (expected.status === game.status &&
    expected.questionIndex === game.questionIndex);

/**
 * What a host action does from the current position. A stale `expected`
 * (double click, two host tabs) yields `noop` instead of skipping ahead.
 */
export function nextTransition(
  game: GamePosition,
  action: Exclude<HostAction, 'kick'>,
  expected?: Expected,
): Transition {
  if (game.status === 'finished') return { kind: 'noop' };
  if (action === 'end') return { kind: 'finish' };
  if (!matches(game, expected)) return { kind: 'noop' };

  switch (action) {
    case 'start':
      return game.status === 'lobby' ? { kind: 'start' } : { kind: 'noop' };
    case 'close':
      return game.status === 'question' ? { kind: 'reveal' } : { kind: 'noop' };
    case 'next': {
      if (game.status === 'reveal') return { kind: 'leaderboard' };
      if (game.status !== 'leaderboard') return { kind: 'noop' };
      const next = (game.questionIndex ?? -1) + 1;
      return next < game.questionCount
        ? { kind: 'question', index: next }
        : { kind: 'finish' };
    }
  }
}

/**
 * Without `force`, a question only closes once the deadline has passed or
 * every active player has answered. Returns how long to wait otherwise.
 */
export function canClose({
  now,
  deadline,
  answered,
  players,
  force,
}: {
  now: number;
  deadline: number;
  answered: number;
  players: number;
  force: boolean;
}): { ok: true } | { ok: false; retryInMs: number } {
  if (force || now >= deadline || (players > 0 && answered >= players)) {
    return { ok: true };
  }
  return { ok: false, retryInMs: deadline - now };
}

/** Answers are accepted up to and including the deadline. */
export const acceptsAnswer = (now: number, deadline: number) => now <= deadline;
