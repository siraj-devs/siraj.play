/**
 * Client-safe views of a game. Nothing here may carry correct answers except
 * `QuestionReveal`, which is only sent once a question is closed.
 */
import type { GameStatus, PlayerProvider, PlayerStatus } from '@/db/schema';
import type { GameSnapshotQuestionType } from '@/types/game-snapshot';

export type { GameStatus, PlayerProvider, PlayerStatus };

export type PublicOption = { id: string; text: string };

type PublicQuestionBase = {
  id: string;
  text: string;
  mediaUrl: string | null;
  timeLimitSec: number;
  points: number;
};

export type PublicQuestion =
  | (PublicQuestionBase & {
      type: 'single_choice' | 'multi_choice' | 'true_false';
      /** Display order (already shuffled when enabled). */
      options: PublicOption[];
    })
  | (PublicQuestionBase & {
      type: 'puzzle';
      /** Always shuffled, never in the correct order. */
      items: PublicOption[];
    })
  | (PublicQuestionBase & {
      type: 'slider';
      slider: { min: number; max: number; step: number; unit: string | null };
    });

export type AnswerDistribution = {
  answered: number;
  /** accuracy = 1 */
  correct: number;
  /** 0 < accuracy < 1 */
  partial: number;
  wrong: number;
  /** Choice questions: how many players picked each option. */
  optionCounts: Record<string, number> | null;
  /** Slider questions: submitted values, sorted. */
  sliderValues: number[] | null;
};

export type QuestionReveal = {
  questionId: string;
  type: GameSnapshotQuestionType;
  explanation: string | null;
  correctOptionIds: string[] | null;
  correctOrder: PublicOption[] | null;
  slider: { correctValue: number; tolerance: number } | null;
  distribution: AnswerDistribution;
};

export type PublicPlayer = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  provider: PlayerProvider;
};

export type PendingGuest = {
  id: string;
  displayName: string;
  requestedAt: number;
};

export type LeaderboardEntry = PublicPlayer & {
  rank: number;
  score: number;
  correctCount: number;
  totalAnswerTimeMs: number;
};

export type MyResult = {
  answered: boolean;
  accuracy: number;
  points: number;
  correct: boolean;
};

export type GameStateView = {
  role: 'host' | 'player';
  /** Epoch ms on the server when this view was built. */
  serverTime: number;
  gameId: string;
  title: string;
  status: GameStatus;
  /** Host only. */
  pin: string | null;
  questionIndex: number | null;
  questionCount: number;
  question: PublicQuestion | null;
  /** Epoch ms. */
  questionStartedAt: number | null;
  questionDeadlineAt: number | null;
  answerCount: number;
  playerCount: number;
  /** Host only: count of pending guest requests (names via listPendingGuests). */
  pendingGuestCount: number;
  /** Host only (players get the count). */
  players: PublicPlayer[];
  reveal: QuestionReveal | null;
  leaderboard: LeaderboardEntry[] | null;
  me: {
    playerId: string;
    displayName: string;
    avatarUrl: string | null;
    provider: PlayerProvider;
    /** Join approval status (guests may be pending/declined). */
    status: PlayerStatus;
    answeredCurrent: boolean;
    lastResult: MyResult | null;
    score: number;
    rank: number | null;
  } | null;
};

export const API_ERROR_CODES = [
  'bad_request',
  'unauthenticated',
  'forbidden',
  'not_found',
  'invalid_pin',
  'rate_limited',
  'kicked',
  'declined',
  'game_full',
  'pending_full',
  'nickname_invalid',
  'nickname_taken',
  'not_joinable',
  'question_closed',
  'already_answered',
  'invalid_answer',
  'too_early',
  'no_players',
  'invalid_signature',
  'idempotency_conflict',
  'server_error',
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export type ApiError = {
  error: ApiErrorCode;
  message?: string;
  retryInMs?: number;
};

export type Result<T> =
  ({ ok: true } & T) | { ok: false; error: ApiErrorCode; retryInMs?: number };
