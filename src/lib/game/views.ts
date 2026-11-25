import type { GameSnapshot, GameSnapshotQuestion } from '@/types/game-snapshot';
import { displayOptions, displayPuzzleItems } from './shuffle';
import type {
  AnswerDistribution,
  PublicQuestion,
  QuestionReveal,
} from './types';

export function findQuestion(
  snapshot: GameSnapshot,
  questionOrder: string[],
  index: number | null,
): GameSnapshotQuestion | null {
  if (index === null || index < 0 || index >= questionOrder.length) return null;
  return snapshot.questions.find((q) => q.id === questionOrder[index]) ?? null;
}

/**
 * The question as shown while it is open. Built field by field so correct
 * flags, correctValue, tolerance, and the puzzle solution can never leak.
 */
export function toPublicQuestion(
  question: GameSnapshotQuestion,
  snapshot: GameSnapshot,
  seed: string,
): PublicQuestion {
  const base = {
    id: question.id,
    text: question.text,
    mediaUrl: question.mediaUrl,
    timeLimitSec: question.timeLimitSec,
    points: snapshot.settings.pointsMode === 'none' ? 0 : question.points,
  };
  switch (question.type) {
    case 'single_choice':
    case 'multi_choice':
    case 'true_false':
      return {
        ...base,
        type: question.type,
        options: displayOptions(
          question,
          snapshot.settings.shuffleOptions,
          seed,
        ).map((option) => ({ id: option.id, text: option.text })),
      };
    case 'puzzle':
      return {
        ...base,
        type: 'puzzle',
        items: displayPuzzleItems(question.items, question.id, seed).map(
          (item) => ({
            id: item.id,
            text: item.text,
          }),
        ),
      };
    case 'slider': {
      const { min, max, step, unit } = question.slider;
      return { ...base, type: 'slider', slider: { min, max, step, unit } };
    }
  }
}

type StoredAnswer = { payload: unknown; accuracy: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function buildDistribution(
  question: GameSnapshotQuestion,
  stored: StoredAnswer[],
): AnswerDistribution {
  const distribution: AnswerDistribution = {
    answered: stored.length,
    correct: stored.filter((a) => a.accuracy >= 1).length,
    partial: stored.filter((a) => a.accuracy > 0 && a.accuracy < 1).length,
    wrong: stored.filter((a) => a.accuracy <= 0).length,
    optionCounts: null,
    sliderValues: null,
  };

  if (question.type === 'slider') {
    distribution.sliderValues = stored
      .map((a) => (isRecord(a.payload) ? a.payload.value : null))
      .filter((value): value is number => typeof value === 'number')
      .sort((a, b) => a - b);
  } else if (question.type !== 'puzzle') {
    const counts: Record<string, number> = Object.fromEntries(
      question.options.map((option) => [option.id, 0]),
    );
    for (const answer of stored) {
      if (!isRecord(answer.payload)) continue;
      const picked =
        typeof answer.payload.optionId === 'string'
          ? [answer.payload.optionId]
          : Array.isArray(answer.payload.optionIds)
            ? answer.payload.optionIds
            : [];
      for (const id of picked) {
        if (typeof id === 'string' && id in counts) counts[id] += 1;
      }
    }
    distribution.optionCounts = counts;
  }
  return distribution;
}

export function buildReveal(
  question: GameSnapshotQuestion,
  stored: StoredAnswer[],
): QuestionReveal {
  return {
    questionId: question.id,
    type: question.type,
    explanation: question.explanation,
    correctOptionIds:
      question.type === 'puzzle' || question.type === 'slider'
        ? null
        : question.options.filter((o) => o.isCorrect).map((o) => o.id),
    correctOrder:
      question.type === 'puzzle'
        ? [...question.items]
            .sort((a, b) => a.position - b.position)
            .map((item) => ({ id: item.id, text: item.text }))
        : null,
    slider:
      question.type === 'slider'
        ? {
            correctValue: question.slider.correctValue,
            tolerance: question.slider.tolerance,
          }
        : null,
    distribution: buildDistribution(question, stored),
  };
}
