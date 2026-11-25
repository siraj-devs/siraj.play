import type {
  GameSnapshotPointsMode,
  GameSnapshotQuestion,
} from '@/types/game-snapshot';
import type { AnswerPayload } from './payload';

export { parseAnswerPayload, type AnswerPayload } from './payload';

const EPSILON = 1e-9;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** Accuracy in [0, 1]. A payload of the wrong type scores 0. */
export function computeAccuracy(
  question: GameSnapshotQuestion,
  payload: AnswerPayload,
): number {
  switch (question.type) {
    case 'single_choice':
    case 'true_false': {
      if (payload.type !== question.type) return 0;
      const option = question.options.find((o) => o.id === payload.optionId);
      return option?.isCorrect ? 1 : 0;
    }
    case 'multi_choice': {
      if (payload.type !== 'multi_choice') return 0;
      const correct = new Set(
        question.options.filter((o) => o.isCorrect).map((o) => o.id),
      );
      if (correct.size === 0) return 0;
      const picks = new Set(payload.optionIds);
      let correctPicks = 0;
      let wrongPicks = 0;
      for (const id of picks) {
        if (correct.has(id)) correctPicks += 1;
        else wrongPicks += 1;
      }
      return Math.max(0, (correctPicks - wrongPicks) / correct.size);
    }
    case 'puzzle': {
      if (payload.type !== 'puzzle') return 0;
      const solution = [...question.items]
        .sort((a, b) => a.position - b.position)
        .map((item) => item.id);
      const inPlace = solution.filter(
        (id, i) => payload.order[i] === id,
      ).length;
      return inPlace / solution.length;
    }
    case 'slider': {
      if (payload.type !== 'slider') return 0;
      const { min, max, correctValue, tolerance } = question.slider;
      const distance = Math.abs(payload.value - correctValue);
      if (distance <= tolerance + EPSILON) return 1;
      const halfRange = (max - min) / 2;
      if (halfRange <= 0) return 0;
      return clamp(1 - (distance - tolerance) / halfRange, 0, 1);
    }
  }
}

/** `1 − 0.5 × elapsed / timeLimit`, clamped to [0.5, 1]. */
export function speedFactor(elapsedMs: number, timeLimitSec: number): number {
  if (timeLimitSec <= 0) return 0.5;
  return clamp(1 - 0.5 * (elapsedMs / (timeLimitSec * 1000)), 0.5, 1);
}

export function computePoints({
  basePoints,
  accuracy,
  elapsedMs,
  timeLimitSec,
  pointsMode,
}: {
  basePoints: number;
  accuracy: number;
  elapsedMs: number;
  timeLimitSec: number;
  pointsMode: GameSnapshotPointsMode;
}): number {
  if (accuracy <= 0 || pointsMode === 'none') return 0;
  if (pointsMode === 'fixed') return Math.round(basePoints * accuracy);
  return Math.round(
    basePoints * accuracy * speedFactor(elapsedMs, timeLimitSec),
  );
}

/** Accuracy as stored (numeric(5,4)). */
export const roundAccuracy = (accuracy: number) =>
  Math.round(accuracy * 10_000) / 10_000;

export function scoreAnswer({
  question,
  payload,
  elapsedMs,
  pointsMode,
}: {
  question: GameSnapshotQuestion;
  payload: AnswerPayload;
  elapsedMs: number;
  pointsMode: GameSnapshotPointsMode;
}): { accuracy: number; points: number } {
  const accuracy = computeAccuracy(question, payload);
  return {
    accuracy: roundAccuracy(accuracy),
    points: computePoints({
      basePoints: question.points,
      accuracy,
      elapsedMs: Math.max(0, elapsedMs),
      timeLimitSec: question.timeLimitSec,
      pointsMode,
    }),
  };
}

export type LeaderboardInput<T> = T & {
  score: number;
  totalAnswerTimeMs: number;
};

export type RankedEntry<T> = LeaderboardInput<T> & { rank: number };

/**
 * Total points descending, ties broken by lower total answer time. Entries
 * equal on both share a rank (1, 2, 2, 4).
 */
export function rankLeaderboard<T>(
  entries: LeaderboardInput<T>[],
): RankedEntry<T>[] {
  const sorted = [...entries].sort(
    (a, b) => b.score - a.score || a.totalAnswerTimeMs - b.totalAnswerTimeMs,
  );
  let rank = 0;
  return sorted.map((entry, index) => {
    const previous = sorted[index - 1];
    const tied =
      previous &&
      previous.score === entry.score &&
      previous.totalAnswerTimeMs === entry.totalAnswerTimeMs;
    if (!tied) rank = index + 1;
    return { ...entry, rank };
  });
}
