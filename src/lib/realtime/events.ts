import type {
  LeaderboardEntry,
  PublicPlayer,
  PublicQuestion,
  QuestionReveal,
} from '@/lib/game/types';

/**
 * Broadcast on `game:{gameId}`. Only the server publishes. Never put correct
 * answers in anything but `reveal`, and never per-player answers.
 * Guest join events never include nicknames — hosts fetch those via the API.
 */
export type GameEvent =
  | { type: 'player_joined'; player: PublicPlayer; playerCount: number }
  | { type: 'player_left'; playerId: string; playerCount: number }
  | { type: 'join_request_count'; count: number }
  | {
      type: 'join_decision';
      playerId: string;
      decision: 'approved' | 'declined';
    }
  | { type: 'game_started' }
  | {
      type: 'question_started';
      questionIndex: number;
      questionCount: number;
      question: PublicQuestion;
      /** Epoch ms. */
      startedAt: number;
      deadlineAt: number;
      serverTime: number;
    }
  | {
      type: 'answer_count';
      questionIndex: number;
      count: number;
      playerCount: number;
    }
  | { type: 'question_closed'; questionIndex: number }
  | { type: 'reveal'; questionIndex: number; reveal: QuestionReveal }
  | {
      type: 'leaderboard';
      questionIndex: number;
      entries: LeaderboardEntry[];
      isFinal: boolean;
    }
  | { type: 'game_finished'; entries: LeaderboardEntry[] };

export type GameEventType = GameEvent['type'];

export const GAME_EVENT_TYPES: readonly GameEventType[] = [
  'player_joined',
  'player_left',
  'join_request_count',
  'join_decision',
  'game_started',
  'question_started',
  'answer_count',
  'question_closed',
  'reveal',
  'leaderboard',
  'game_finished',
];

export const gameChannel = (gameId: string) => `game:${gameId}`;

/** Leaderboard size in broadcasts (players fetch their own rank via /state). */
export const LEADERBOARD_BROADCAST_SIZE = 10;
