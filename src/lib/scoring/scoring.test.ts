import type {
  GameSnapshotChoiceQuestion,
  GameSnapshotPuzzleQuestion,
  GameSnapshotSliderQuestion,
} from '@/types/game-snapshot';
import { describe, expect, it } from 'vitest';
import {
  computeAccuracy,
  computePoints,
  parseAnswerPayload,
  rankLeaderboard,
  roundAccuracy,
  scoreAnswer,
  speedFactor,
} from '.';

const base = {
  position: 1,
  text: 'q',
  mediaUrl: null,
  timeLimitSec: 20,
  points: 1000,
  explanation: null,
};

const single: GameSnapshotChoiceQuestion = {
  ...base,
  id: 'single',
  type: 'single_choice',
  options: [
    { id: 'a', position: 1, text: 'A', isCorrect: false },
    { id: 'b', position: 2, text: 'B', isCorrect: true },
    { id: 'c', position: 3, text: 'C', isCorrect: false },
  ],
};

const trueFalse: GameSnapshotChoiceQuestion = {
  ...base,
  id: 'tf',
  type: 'true_false',
  options: [
    { id: 't', position: 1, text: 'صح', isCorrect: true },
    { id: 'f', position: 2, text: 'خطأ', isCorrect: false },
  ],
};

const multi: GameSnapshotChoiceQuestion = {
  ...base,
  id: 'multi',
  type: 'multi_choice',
  options: [
    { id: 'a', position: 1, text: 'A', isCorrect: true },
    { id: 'b', position: 2, text: 'B', isCorrect: true },
    { id: 'c', position: 3, text: 'C', isCorrect: false },
    { id: 'd', position: 4, text: 'D', isCorrect: false },
  ],
};

const puzzle: GameSnapshotPuzzleQuestion = {
  ...base,
  id: 'puzzle',
  type: 'puzzle',
  items: [
    { id: 'i1', position: 1, text: '1' },
    { id: 'i2', position: 2, text: '2' },
    { id: 'i3', position: 3, text: '3' },
    { id: 'i4', position: 4, text: '4' },
  ],
};

const slider: GameSnapshotSliderQuestion = {
  ...base,
  id: 'slider',
  type: 'slider',
  slider: {
    min: 0,
    max: 100,
    step: 1,
    correctValue: 40,
    tolerance: 2,
    unit: null,
  },
};

describe('computeAccuracy', () => {
  it('single_choice: 1 for the correct option, 0 otherwise', () => {
    expect(
      computeAccuracy(single, { type: 'single_choice', optionId: 'b' }),
    ).toBe(1);
    expect(
      computeAccuracy(single, { type: 'single_choice', optionId: 'a' }),
    ).toBe(0);
  });

  it('true_false: 1 for صح when صح is correct', () => {
    expect(
      computeAccuracy(trueFalse, { type: 'true_false', optionId: 't' }),
    ).toBe(1);
    expect(
      computeAccuracy(trueFalse, { type: 'true_false', optionId: 'f' }),
    ).toBe(0);
  });

  it('multi_choice: (correct − wrong) / totalCorrect, floored at 0', () => {
    const score = (optionIds: string[]) =>
      computeAccuracy(multi, { type: 'multi_choice', optionIds });
    expect(score(['a', 'b'])).toBe(1);
    expect(score(['a'])).toBe(0.5);
    expect(score(['a', 'c'])).toBe(0);
    expect(score(['a', 'b', 'c'])).toBe(0.5);
    expect(score(['c', 'd'])).toBe(0);
    expect(score(['a', 'b', 'c', 'd'])).toBe(0);
  });

  it('puzzle: items in the correct position ÷ total', () => {
    const score = (order: string[]) =>
      computeAccuracy(puzzle, { type: 'puzzle', order });
    expect(score(['i1', 'i2', 'i3', 'i4'])).toBe(1);
    expect(score(['i1', 'i2', 'i4', 'i3'])).toBe(0.5);
    expect(score(['i4', 'i3', 'i2', 'i1'])).toBe(0);
    expect(score(['i2', 'i1', 'i3', 'i4'])).toBe(0.5);
  });

  it('puzzle: uses position, not the listed order of items', () => {
    const shuffled = { ...puzzle, items: [...puzzle.items].reverse() };
    expect(
      computeAccuracy(shuffled, {
        type: 'puzzle',
        order: ['i1', 'i2', 'i3', 'i4'],
      }),
    ).toBe(1);
  });

  it('slider: 1 within tolerance (inclusive)', () => {
    const score = (value: number) =>
      computeAccuracy(slider, { type: 'slider', value });
    expect(score(40)).toBe(1);
    expect(score(42)).toBe(1);
    expect(score(38)).toBe(1);
  });

  it('slider: linear decay beyond tolerance over half the range', () => {
    const score = (value: number) =>
      computeAccuracy(slider, { type: 'slider', value });
    // distance 12, tolerance 2 → 1 − 10 / 50
    expect(score(52)).toBeCloseTo(0.8);
    expect(score(28)).toBeCloseTo(0.8);
    expect(score(92)).toBe(0);
    expect(score(100)).toBe(0);
  });

  it('slider: exact answers with zero tolerance and fractional steps', () => {
    const exact: GameSnapshotSliderQuestion = {
      ...slider,
      slider: {
        min: 0,
        max: 1,
        step: 0.1,
        correctValue: 0.3,
        tolerance: 0,
        unit: null,
      },
    };
    expect(computeAccuracy(exact, { type: 'slider', value: 0.1 + 0.2 })).toBe(
      1,
    );
    expect(computeAccuracy(exact, { type: 'slider', value: 0.4 })).toBeCloseTo(
      0.8,
    );
  });

  it('returns 0 for a payload of another type', () => {
    expect(computeAccuracy(single, { type: 'slider', value: 1 })).toBe(0);
    expect(
      computeAccuracy(puzzle, { type: 'multi_choice', optionIds: ['i1'] }),
    ).toBe(0);
    expect(computeAccuracy(slider, { type: 'puzzle', order: [] })).toBe(0);
  });
});

describe('speedFactor', () => {
  it('is 1 at the start and 0.5 at the deadline', () => {
    expect(speedFactor(0, 20)).toBe(1);
    expect(speedFactor(10_000, 20)).toBe(0.75);
    expect(speedFactor(20_000, 20)).toBe(0.5);
  });

  it('is clamped to [0.5, 1]', () => {
    expect(speedFactor(-500, 20)).toBe(1);
    expect(speedFactor(60_000, 20)).toBe(0.5);
    expect(speedFactor(1000, 0)).toBe(0.5);
  });
});

describe('computePoints', () => {
  const args = {
    basePoints: 1000,
    accuracy: 1,
    elapsedMs: 0,
    timeLimitSec: 20,
    pointsMode: 'standard' as const,
  };

  it('round(points × accuracy × speedFactor)', () => {
    expect(computePoints(args)).toBe(1000);
    expect(computePoints({ ...args, elapsedMs: 10_000 })).toBe(750);
    expect(computePoints({ ...args, accuracy: 0.5, elapsedMs: 5_000 })).toBe(
      438,
    );
    expect(computePoints({ ...args, accuracy: 2 / 3, elapsedMs: 0 })).toBe(667);
  });

  it('accuracy 0 means 0 points, even when instant', () => {
    expect(computePoints({ ...args, accuracy: 0 })).toBe(0);
  });

  it('0-point questions score 0', () => {
    expect(computePoints({ ...args, basePoints: 0 })).toBe(0);
  });

  it('fixed mode ignores speed, none mode scores nothing', () => {
    expect(
      computePoints({ ...args, pointsMode: 'fixed', elapsedMs: 19_000 }),
    ).toBe(1000);
    expect(computePoints({ ...args, pointsMode: 'fixed', accuracy: 0.5 })).toBe(
      500,
    );
    expect(computePoints({ ...args, pointsMode: 'none' })).toBe(0);
  });
});

describe('scoreAnswer', () => {
  it('stores accuracy rounded to 4 decimals and clamps negative elapsed', () => {
    const result = scoreAnswer({
      question: { ...puzzle, items: puzzle.items.slice(0, 3) },
      payload: { type: 'puzzle', order: ['i1', 'i2', 'i4'] },
      elapsedMs: -100,
      pointsMode: 'standard',
    });
    expect(result.accuracy).toBe(0.6667);
    expect(result.points).toBe(667);
    expect(roundAccuracy(1 / 3)).toBe(0.3333);
  });
});

describe('parseAnswerPayload', () => {
  it('accepts valid payloads for every type', () => {
    expect(
      parseAnswerPayload(single, { type: 'single_choice', optionId: 'a' }).ok,
    ).toBe(true);
    expect(
      parseAnswerPayload(trueFalse, { type: 'true_false', optionId: 'f' }).ok,
    ).toBe(true);
    expect(
      parseAnswerPayload(multi, { type: 'multi_choice', optionIds: ['a', 'c'] })
        .ok,
    ).toBe(true);
    expect(
      parseAnswerPayload(puzzle, {
        type: 'puzzle',
        order: ['i4', 'i3', 'i2', 'i1'],
      }).ok,
    ).toBe(true);
    expect(parseAnswerPayload(slider, { type: 'slider', value: 55 }).ok).toBe(
      true,
    );
  });

  it('rejects option ids that do not belong to the question', () => {
    expect(
      parseAnswerPayload(single, { type: 'single_choice', optionId: 'zz' }).ok,
    ).toBe(false);
    expect(
      parseAnswerPayload(multi, {
        type: 'multi_choice',
        optionIds: ['a', 'zz'],
      }).ok,
    ).toBe(false);
  });

  it('rejects a mismatched type and extra keys', () => {
    expect(
      parseAnswerPayload(single, { type: 'true_false', optionId: 'a' }).ok,
    ).toBe(false);
    expect(
      parseAnswerPayload(single, {
        type: 'single_choice',
        optionId: 'a',
        points: 9999,
      }).ok,
    ).toBe(false);
    expect(parseAnswerPayload(single, null).ok).toBe(false);
  });

  it('multi_choice: rejects empty and duplicate selections', () => {
    expect(
      parseAnswerPayload(multi, { type: 'multi_choice', optionIds: [] }).ok,
    ).toBe(false);
    expect(
      parseAnswerPayload(multi, { type: 'multi_choice', optionIds: ['a', 'a'] })
        .ok,
    ).toBe(false);
  });

  it('puzzle: requires every item exactly once', () => {
    const check = (order: string[]) =>
      parseAnswerPayload(puzzle, { type: 'puzzle', order }).ok;
    expect(check(['i1', 'i2', 'i3'])).toBe(false);
    expect(check(['i1', 'i1', 'i2', 'i3'])).toBe(false);
    expect(check(['i1', 'i2', 'i3', 'x'])).toBe(false);
    expect(check(['i1', 'i2', 'i3', 'i4', 'i4'])).toBe(false);
  });

  it('slider: value must be finite, on a step, inside the range', () => {
    const check = (value: unknown) =>
      parseAnswerPayload(slider, { type: 'slider', value }).ok;
    expect(check(0)).toBe(true);
    expect(check(100)).toBe(true);
    expect(check(-1)).toBe(false);
    expect(check(101)).toBe(false);
    expect(check(40.5)).toBe(false);
    expect(check(Number.NaN)).toBe(false);
    expect(check('40')).toBe(false);

    const decimal: GameSnapshotSliderQuestion = {
      ...slider,
      slider: {
        min: -1,
        max: 1,
        step: 0.25,
        correctValue: 0,
        tolerance: 0,
        unit: null,
      },
    };
    expect(
      parseAnswerPayload(decimal, { type: 'slider', value: 0.75 }).ok,
    ).toBe(true);
    expect(parseAnswerPayload(decimal, { type: 'slider', value: 0.7 }).ok).toBe(
      false,
    );
  });
});

describe('rankLeaderboard', () => {
  it('sorts by score desc, then by lower total answer time', () => {
    const ranked = rankLeaderboard([
      { id: 'slow', score: 900, totalAnswerTimeMs: 30_000 },
      { id: 'top', score: 1200, totalAnswerTimeMs: 50_000 },
      { id: 'fast', score: 900, totalAnswerTimeMs: 10_000 },
    ]);
    expect(ranked.map((entry) => [entry.id, entry.rank])).toEqual([
      ['top', 1],
      ['fast', 2],
      ['slow', 3],
    ]);
  });

  it('gives exact ties the same rank and skips the next', () => {
    const ranked = rankLeaderboard([
      { id: 'a', score: 500, totalAnswerTimeMs: 1000 },
      { id: 'b', score: 500, totalAnswerTimeMs: 1000 },
      { id: 'c', score: 100, totalAnswerTimeMs: 1000 },
    ]);
    expect(ranked.map((entry) => entry.rank)).toEqual([1, 1, 3]);
  });

  it('handles an empty list', () => {
    expect(rankLeaderboard([])).toEqual([]);
  });
});
