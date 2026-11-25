import type { PlayerProvider } from '@/db/schema';

/** Body of `POST ${BASE_APP_URL}/api/play/results`. */
export type ResultsPayload = {
  gameId: string;
  sessionId: string;
  finishedAt: string;
  questionCount: number;
  players: {
    provider: PlayerProvider;
    providerUserId: string;
    displayName: string;
    rank: number;
    score: number;
    /** Answers with accuracy = 1. */
    correctCount: number;
    totalAnswerTimeMs: number;
  }[];
};

/** Exponential backoff: 30 s, 1 min, 2 min, … capped at 6 h. */
export function nextAttemptDelayMs(attempts: number): number {
  return Math.min(30_000 * 2 ** Math.max(0, attempts - 1), 6 * 60 * 60 * 1000);
}
