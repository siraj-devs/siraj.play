import type { GameEvent } from '@/lib/realtime/events';
import type { GameStateView } from './types';

/**
 * Applies a realtime event to the client's view. Events are hints: after any
 * state transition the client also resyncs from /state, which is the source
 * of truth (and corrects anything missed or forged on the public channel).
 */
export function applyGameEvent(
  state: GameStateView,
  event: GameEvent,
): GameStateView {
  if (state.status === 'finished' && event.type !== 'game_finished')
    return state;

  switch (event.type) {
    case 'player_joined':
      return {
        ...state,
        playerCount: event.playerCount,
        players:
          state.role === 'host' &&
          !state.players.some((p) => p.id === event.player.id)
            ? [...state.players, event.player]
            : state.players,
      };
    case 'player_left':
      return {
        ...state,
        playerCount: event.playerCount,
        players: state.players.filter((p) => p.id !== event.playerId),
      };
    case 'join_request_count':
      if (state.role !== 'host') return state;
      return { ...state, pendingGuestCount: event.count };
    case 'join_decision':
      if (state.me?.playerId !== event.playerId) return state;
      return {
        ...state,
        me: {
          ...state.me,
          status: event.decision === 'approved' ? 'approved' : 'declined',
        },
      };
    case 'game_started':
      return state;
    case 'question_started':
      if (
        state.status === 'question' &&
        state.questionIndex === event.questionIndex
      ) {
        return state;
      }
      return {
        ...state,
        status: 'question',
        questionIndex: event.questionIndex,
        questionCount: event.questionCount,
        question: event.question,
        questionStartedAt: event.startedAt,
        questionDeadlineAt: event.deadlineAt,
        answerCount: 0,
        reveal: null,
        leaderboard: null,
        me: state.me
          ? { ...state.me, answeredCurrent: false, lastResult: null }
          : null,
      };
    case 'answer_count':
      if (state.questionIndex !== event.questionIndex) return state;
      return {
        ...state,
        answerCount: event.count,
        playerCount: event.playerCount,
      };
    case 'question_closed':
      if (
        state.status !== 'question' ||
        state.questionIndex !== event.questionIndex
      ) {
        return state;
      }
      return { ...state, status: 'reveal' };
    case 'reveal':
      if (state.questionIndex !== event.questionIndex) return state;
      return { ...state, status: 'reveal', reveal: event.reveal };
    case 'leaderboard':
      if (state.questionIndex !== event.questionIndex) return state;
      return {
        ...state,
        status: 'leaderboard',
        leaderboard: event.entries,
        reveal: null,
      };
    case 'game_finished':
      return {
        ...state,
        status: 'finished',
        pin: null,
        question: null,
        reveal: null,
        leaderboard: event.entries,
      };
  }
}

/** Events after which the client should refetch /state. */
export const RESYNC_EVENTS: ReadonlySet<GameEvent['type']> = new Set([
  'game_started',
  'question_started',
  'question_closed',
  'reveal',
  'leaderboard',
  'game_finished',
  'player_left',
  'join_decision',
]);
