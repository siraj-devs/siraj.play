import { describe, expect, it } from 'vitest';
import { applyGameEvent } from './reducer';
import type { GameStateView } from './types';

const lobby: GameStateView = {
  role: 'player',
  serverTime: 0,
  gameId: 'g',
  title: 'Quiz',
  status: 'lobby',
  pin: null,
  questionIndex: null,
  questionCount: 2,
  question: null,
  questionStartedAt: null,
  questionDeadlineAt: null,
  answerCount: 0,
  playerCount: 1,
  pendingGuestCount: 0,
  players: [],
  reveal: null,
  leaderboard: null,
  me: {
    playerId: 'p1',
    displayName: 'me',
    avatarUrl: null,
    provider: '42',
    status: 'approved',
    answeredCurrent: false,
    lastResult: null,
    score: 0,
    rank: null,
  },
};

const question = {
  id: 'q1',
  type: 'slider' as const,
  text: 'How many?',
  mediaUrl: null,
  timeLimitSec: 10,
  points: 1000,
  slider: { min: 0, max: 10, step: 1, unit: null },
};

describe('applyGameEvent', () => {
  it('starts a question and resets per-question state', () => {
    const answered = { ...lobby, me: { ...lobby.me!, answeredCurrent: true } };
    const next = applyGameEvent(answered, {
      type: 'question_started',
      questionIndex: 0,
      questionCount: 2,
      question,
      startedAt: 1000,
      deadlineAt: 11_000,
      serverTime: 1000,
    });
    expect(next).toMatchObject({
      status: 'question',
      questionIndex: 0,
      question,
      questionDeadlineAt: 11_000,
      answerCount: 0,
    });
    expect(next.me?.answeredCurrent).toBe(false);
  });

  it('ignores stale answer counts and reveals for other questions', () => {
    const inQuestion = {
      ...lobby,
      status: 'question' as const,
      questionIndex: 1,
    };
    expect(
      applyGameEvent(inQuestion, {
        type: 'answer_count',
        questionIndex: 0,
        count: 5,
        playerCount: 9,
      }),
    ).toBe(inQuestion);
    expect(
      applyGameEvent(inQuestion, {
        type: 'answer_count',
        questionIndex: 1,
        count: 5,
        playerCount: 9,
      }),
    ).toMatchObject({ answerCount: 5, playerCount: 9 });
  });

  it('host keeps a deduplicated player list', () => {
    const host = { ...lobby, role: 'host' as const, me: null };
    const player = {
      id: 'p2',
      displayName: 'b',
      avatarUrl: null,
      provider: 'discord' as const,
    };
    const once = applyGameEvent(host, {
      type: 'player_joined',
      player,
      playerCount: 2,
    });
    const twice = applyGameEvent(once, {
      type: 'player_joined',
      player,
      playerCount: 2,
    });
    expect(twice.players).toEqual([player]);
    expect(
      applyGameEvent(twice, {
        type: 'player_left',
        playerId: 'p2',
        playerCount: 1,
      }).players,
    ).toEqual([]);
  });

  it('nothing but game_finished changes a finished game', () => {
    const finished = { ...lobby, status: 'finished' as const };
    expect(
      applyGameEvent(finished, { type: 'question_closed', questionIndex: 0 }),
    ).toBe(finished);
  });

  it('join_request_count updates the host only', () => {
    const host = { ...lobby, role: 'host' as const, me: null };
    expect(
      applyGameEvent(host, { type: 'join_request_count', count: 3 })
        .pendingGuestCount,
    ).toBe(3);
    expect(
      applyGameEvent(lobby, { type: 'join_request_count', count: 3 }),
    ).toBe(lobby);
  });

  it('join_decision updates the matching guest', () => {
    const pending = {
      ...lobby,
      me: { ...lobby.me!, status: 'pending' as const },
    };
    expect(
      applyGameEvent(pending, {
        type: 'join_decision',
        playerId: 'p1',
        decision: 'approved',
      }).me?.status,
    ).toBe('approved');
    expect(
      applyGameEvent(pending, {
        type: 'join_decision',
        playerId: 'other',
        decision: 'declined',
      }),
    ).toBe(pending);
  });
});
