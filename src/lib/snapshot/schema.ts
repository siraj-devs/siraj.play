import type { GameSnapshot } from '@/types/game-snapshot';
import { z } from 'zod';
import { isValidSliderValue } from './slider';

const nonBlank = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => value.trim().length > 0, 'must not be empty');

const id = z.string().min(1).max(200);
const text = nonBlank(1000);
const position = z.number().int().min(1);

const optionSchema = z.object({
  id,
  position,
  text: nonBlank(500),
  isCorrect: z.boolean(),
});

const puzzleItemSchema = z.object({
  id,
  position,
  text: nonBlank(500),
});

const sliderSchema = z.object({
  min: z.number().finite(),
  max: z.number().finite(),
  step: z.number().finite().positive(),
  correctValue: z.number().finite(),
  tolerance: z.number().finite().min(0),
  unit: z.string().max(40).nullable(),
});

const questionBase = {
  id,
  position,
  text,
  mediaUrl: z.url().max(2000).nullable(),
  timeLimitSec: z.number().int().min(5).max(120),
  points: z.number().int().min(0).max(2000),
  explanation: z.string().max(2000).nullable(),
};

const choiceQuestionSchema = z.object({
  ...questionBase,
  type: z.enum(['single_choice', 'multi_choice', 'true_false']),
  options: z.array(optionSchema).min(2).max(6),
});

const puzzleQuestionSchema = z.object({
  ...questionBase,
  type: z.literal('puzzle'),
  items: z.array(puzzleItemSchema).min(3).max(6),
});

const sliderQuestionSchema = z.object({
  ...questionBase,
  type: z.literal('slider'),
  slider: sliderSchema,
});

const questionSchema = z
  .discriminatedUnion('type', [
    choiceQuestionSchema,
    puzzleQuestionSchema,
    sliderQuestionSchema,
  ])
  .superRefine((question, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({ code: 'custom', message });

    if (question.type === 'puzzle') {
      if (
        new Set(question.items.map((item) => item.id)).size !==
        question.items.length
      ) {
        issue('puzzle item ids must be unique');
      }
      const texts = question.items.map((item) =>
        item.text.trim().toLowerCase(),
      );
      if (new Set(texts).size !== texts.length)
        issue('puzzle items must be distinct');
      return;
    }

    if (question.type === 'slider') {
      const { min, max, step, correctValue, tolerance } = question.slider;
      if (!(min < max)) return issue('slider min must be below max');
      if ((max - min) / step > 1000) issue('slider has more than 1000 steps');
      if (!isValidSliderValue(correctValue, question.slider)) {
        issue('slider correctValue must be on a step inside the range');
      }
      if (tolerance > max - min) issue('slider tolerance exceeds the range');
      return;
    }

    const ids = question.options.map((option) => option.id);
    if (new Set(ids).size !== ids.length) issue('option ids must be unique');
    const correct = question.options.filter(
      (option) => option.isCorrect,
    ).length;
    if (question.type === 'multi_choice') {
      if (correct < 1) issue('multi_choice needs at least one correct option');
    } else if (correct !== 1) {
      issue(`${question.type} needs exactly one correct option`);
    }
    if (question.type === 'true_false' && question.options.length !== 2) {
      issue('true_false needs exactly 2 options');
    }
  });

export const gameSnapshotSchema = z
  .object({
    source: z.object({
      app: z.literal('base'),
      sessionId: id,
      templateId: id,
      templateVersion: z.number().int().min(0),
    }),
    host: z.object({
      hostId: id,
      displayName: nonBlank(200),
    }),
    settings: z.object({
      timePerQuestionSec: z.number().int().min(5).max(120),
      shuffleQuestions: z.boolean(),
      shuffleOptions: z.boolean(),
      pointsMode: z.enum(['standard', 'fixed', 'none']),
    }),
    title: nonBlank(300),
    questions: z.array(questionSchema).min(1).max(200),
  })
  .superRefine((snapshot, ctx) => {
    const ids = snapshot.questions.map((question) => question.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', message: 'question ids must be unique' });
    }
  }) satisfies z.ZodType<GameSnapshot>;

export function parseGameSnapshot(
  input: unknown,
): { ok: true; snapshot: GameSnapshot } | { ok: false; error: string } {
  const result = gameSnapshotSchema.safeParse(input);
  if (result.success) return { ok: true, snapshot: result.data };
  return { ok: false, error: z.prettifyError(result.error) };
}
