import { isValidSliderValue } from '@/lib/snapshot/slider';
import type { GameSnapshotQuestion } from '@/types/game-snapshot';
import { z } from 'zod';

export type ChoiceAnswer = {
  type: 'single_choice' | 'true_false';
  optionId: string;
};
export type MultiChoiceAnswer = { type: 'multi_choice'; optionIds: string[] };
export type PuzzleAnswer = { type: 'puzzle'; order: string[] };
export type SliderAnswer = { type: 'slider'; value: number };

export type AnswerPayload =
  ChoiceAnswer | MultiChoiceAnswer | PuzzleAnswer | SliderAnswer;

const idSchema = z.string().min(1).max(200);

/**
 * Validates a client-submitted answer against the question it answers: the
 * type must match, option ids must belong to the question, puzzle orders must
 * contain every item exactly once, and slider values must sit on a step inside
 * the range.
 */
export function parseAnswerPayload(
  question: GameSnapshotQuestion,
  input: unknown,
): { ok: true; payload: AnswerPayload } | { ok: false; error: string } {
  const invalid = (error: string) => ({ ok: false as const, error });

  switch (question.type) {
    case 'single_choice':
    case 'true_false': {
      const parsed = z
        .object({ type: z.literal(question.type), optionId: idSchema })
        .strict()
        .safeParse(input);
      if (!parsed.success) return invalid('invalid payload');
      const known = question.options.some(
        (option) => option.id === parsed.data.optionId,
      );
      if (!known) return invalid('unknown option');
      return { ok: true, payload: parsed.data };
    }
    case 'multi_choice': {
      const parsed = z
        .object({
          type: z.literal('multi_choice'),
          optionIds: z.array(idSchema).min(1).max(question.options.length),
        })
        .strict()
        .safeParse(input);
      if (!parsed.success) return invalid('invalid payload');
      const ids = parsed.data.optionIds;
      if (new Set(ids).size !== ids.length) return invalid('duplicate option');
      const known = new Set(question.options.map((option) => option.id));
      if (!ids.every((id) => known.has(id))) return invalid('unknown option');
      return { ok: true, payload: parsed.data };
    }
    case 'puzzle': {
      const parsed = z
        .object({
          type: z.literal('puzzle'),
          order: z.array(idSchema).length(question.items.length),
        })
        .strict()
        .safeParse(input);
      if (!parsed.success) return invalid('invalid payload');
      const order = parsed.data.order;
      const known = new Set(question.items.map((item) => item.id));
      if (
        new Set(order).size !== order.length ||
        !order.every((id) => known.has(id))
      ) {
        return invalid('order must contain every item exactly once');
      }
      return { ok: true, payload: parsed.data };
    }
    case 'slider': {
      const parsed = z
        .object({ type: z.literal('slider'), value: z.number().finite() })
        .strict()
        .safeParse(input);
      if (!parsed.success) return invalid('invalid payload');
      if (!isValidSliderValue(parsed.data.value, question.slider)) {
        return invalid('value must be on a step inside the range');
      }
      return { ok: true, payload: parsed.data };
    }
  }
}
