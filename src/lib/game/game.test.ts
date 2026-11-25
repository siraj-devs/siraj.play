import type { GameSnapshot } from '@/types/game-snapshot';
import { describe, expect, it } from 'vitest';
import {
  buildQuestionOrder,
  displayOptions,
  displayPuzzleItems,
  seededShuffle,
} from './shuffle';
import { acceptsAnswer, canClose, nextTransition } from './state-machine';
import { buildReveal, toPublicQuestion } from './views';

const snapshot: GameSnapshot = {
  source: { app: 'base', sessionId: 's', templateId: 't', templateVersion: 1 },
  host: { hostId: 'h', displayName: 'Host' },
  settings: {
    timePerQuestionSec: 20,
    shuffleQuestions: true,
    shuffleOptions: true,
    pointsMode: 'standard',
  },
  title: 'Quiz',
  questions: [
    {
      id: 'q1',
      position: 1,
      type: 'multi_choice',
      text: 'Pick',
      mediaUrl: null,
      timeLimitSec: 20,
      points: 1000,
      explanation: 'because',
      options: [
        { id: 'a', position: 1, text: 'A', isCorrect: true },
        { id: 'b', position: 2, text: 'B', isCorrect: false },
        { id: 'c', position: 3, text: 'C', isCorrect: true },
        { id: 'd', position: 4, text: 'D', isCorrect: false },
      ],
    },
    {
      id: 'q2',
      position: 2,
      type: 'puzzle',
      text: 'Order',
      mediaUrl: null,
      timeLimitSec: 30,
      points: 500,
      explanation: null,
      items: [
        { id: 'i1', position: 1, text: 'one' },
        { id: 'i2', position: 2, text: 'two' },
        { id: 'i3', position: 3, text: 'three' },
      ],
    },
    {
      id: 'q3',
      position: 3,
      type: 'slider',
      text: 'How many',
      mediaUrl: null,
      timeLimitSec: 15,
      points: 800,
      explanation: null,
      slider: {
        min: 0,
        max: 50,
        step: 1,
        correctValue: 37,
        tolerance: 3,
        unit: 'kg',
      },
    },
    {
      id: 'q4',
      position: 4,
      type: 'true_false',
      text: 'True?',
      mediaUrl: null,
      timeLimitSec: 10,
      points: 1000,
      explanation: null,
      options: [
        { id: 't', position: 1, text: 'صح', isCorrect: false },
        { id: 'f', position: 2, text: 'خطأ', isCorrect: true },
      ],
    },
  ],
};

describe('seeded shuffle', () => {
  it('is deterministic per seed and keeps every element', () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    expect(seededShuffle(items, 'x')).toEqual(seededShuffle(items, 'x'));
    expect(seededShuffle(items, 'x')).not.toEqual(seededShuffle(items, 'y'));
    expect([...seededShuffle(items, 'x')].sort((a, b) => a - b)).toEqual(items);
  });

  it('keeps authored order when shuffling is off', () => {
    const off = {
      ...snapshot,
      settings: { ...snapshot.settings, shuffleQuestions: false },
    };
    expect(buildQuestionOrder(off, 'g')).toEqual(['q1', 'q2', 'q3', 'q4']);
    expect(buildQuestionOrder(snapshot, 'g').sort()).toEqual([
      'q1',
      'q2',
      'q3',
      'q4',
    ]);
  });

  it('never shuffles صح / خطأ', () => {
    const q4 = snapshot.questions[3];
    if (q4.type !== 'true_false') throw new Error('fixture');
    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      expect(displayOptions(q4, true, seed).map((o) => o.id)).toEqual([
        't',
        'f',
      ]);
    }
  });

  it('never shows a puzzle already solved', () => {
    const q2 = snapshot.questions[1];
    if (q2.type !== 'puzzle') throw new Error('fixture');
    for (let i = 0; i < 200; i += 1) {
      const order = displayPuzzleItems(q2.items, q2.id, `seed-${i}`).map(
        (it) => it.id,
      );
      expect(order).not.toEqual(['i1', 'i2', 'i3']);
      expect([...order].sort()).toEqual(['i1', 'i2', 'i3']);
    }
  });
});

describe('toPublicQuestion', () => {
  it('never leaks correct answers, tolerance, or the puzzle solution', () => {
    for (const question of snapshot.questions) {
      const json = JSON.stringify(toPublicQuestion(question, snapshot, 'seed'));
      expect(json).not.toMatch(
        /isCorrect|correctValue|tolerance|position|explanation/,
      );
    }
  });

  it('keeps the slider range and unit', () => {
    const view = toPublicQuestion(snapshot.questions[2], snapshot, 'seed');
    expect(view).toMatchObject({
      type: 'slider',
      slider: { min: 0, max: 50, step: 1, unit: 'kg' },
    });
  });

  it('shows 0 points in practice mode', () => {
    const practice = {
      ...snapshot,
      settings: { ...snapshot.settings, pointsMode: 'none' as const },
    };
    expect(
      toPublicQuestion(snapshot.questions[0], practice, 'seed').points,
    ).toBe(0);
  });
});

describe('buildReveal', () => {
  it('reports correct options and an option distribution', () => {
    const reveal = buildReveal(snapshot.questions[0], [
      { payload: { type: 'multi_choice', optionIds: ['a', 'c'] }, accuracy: 1 },
      { payload: { type: 'multi_choice', optionIds: ['a'] }, accuracy: 0.5 },
      { payload: { type: 'multi_choice', optionIds: ['b'] }, accuracy: 0 },
    ]);
    expect(reveal.correctOptionIds).toEqual(['a', 'c']);
    expect(reveal.distribution).toMatchObject({
      answered: 3,
      correct: 1,
      partial: 1,
      wrong: 1,
      optionCounts: { a: 2, b: 1, c: 1, d: 0 },
    });
  });

  it('reports the puzzle solution and slider values', () => {
    expect(
      buildReveal(snapshot.questions[1], []).correctOrder?.map((i) => i.id),
    ).toEqual(['i1', 'i2', 'i3']);
    const slider = buildReveal(snapshot.questions[2], [
      { payload: { type: 'slider', value: 40 }, accuracy: 1 },
      { payload: { type: 'slider', value: 10 }, accuracy: 0 },
    ]);
    expect(slider.slider).toEqual({ correctValue: 37, tolerance: 3 });
    expect(slider.distribution.sliderValues).toEqual([10, 40]);
  });
});

describe('state machine', () => {
  const at = (
    status: 'lobby' | 'question' | 'reveal' | 'leaderboard' | 'finished',
    questionIndex: number | null,
  ) => ({
    status,
    questionIndex,
    questionCount: 2,
  });

  it('walks lobby → question → reveal → leaderboard → question → … → finished', () => {
    expect(nextTransition(at('lobby', null), 'start')).toEqual({
      kind: 'start',
    });
    expect(nextTransition(at('question', 0), 'close')).toEqual({
      kind: 'reveal',
    });
    expect(nextTransition(at('reveal', 0), 'next')).toEqual({
      kind: 'leaderboard',
    });
    expect(nextTransition(at('leaderboard', 0), 'next')).toEqual({
      kind: 'question',
      index: 1,
    });
    expect(nextTransition(at('leaderboard', 1), 'next')).toEqual({
      kind: 'finish',
    });
  });

  it('turns a double click into a no-op instead of skipping a question', () => {
    const expected = { status: 'leaderboard' as const, questionIndex: 0 };
    expect(nextTransition(at('leaderboard', 0), 'next', expected)).toEqual({
      kind: 'question',
      index: 1,
    });
    // second click arrives after the first was applied
    expect(nextTransition(at('question', 1), 'next', expected)).toEqual({
      kind: 'noop',
    });
    expect(
      nextTransition(at('reveal', 1), 'close', {
        status: 'question',
        questionIndex: 1,
      }),
    ).toEqual({
      kind: 'noop',
    });
  });

  it('rejects out-of-order actions and anything after finish', () => {
    expect(nextTransition(at('lobby', null), 'next')).toEqual({ kind: 'noop' });
    expect(nextTransition(at('question', 0), 'start')).toEqual({
      kind: 'noop',
    });
    expect(nextTransition(at('question', 0), 'next')).toEqual({ kind: 'noop' });
    expect(nextTransition(at('finished', 1), 'end')).toEqual({ kind: 'noop' });
    expect(nextTransition(at('question', 0), 'end')).toEqual({
      kind: 'finish',
    });
  });

  it('only closes early when forced or when everyone answered', () => {
    const base = {
      now: 1000,
      deadline: 5000,
      answered: 1,
      players: 3,
      force: false,
    };
    expect(canClose(base)).toEqual({ ok: false, retryInMs: 4000 });
    expect(canClose({ ...base, force: true })).toEqual({ ok: true });
    expect(canClose({ ...base, answered: 3 })).toEqual({ ok: true });
    expect(canClose({ ...base, now: 5000 })).toEqual({ ok: true });
    expect(canClose({ ...base, answered: 0, players: 0 })).toEqual({
      ok: false,
      retryInMs: 4000,
    });
  });

  it('accepts answers up to the deadline only', () => {
    expect(acceptsAnswer(5000, 5000)).toBe(true);
    expect(acceptsAnswer(5001, 5000)).toBe(false);
  });
});
