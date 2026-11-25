'use client';

import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import type { PublicQuestion } from '@/lib/game/types';
import { useI18n } from '@/lib/i18n/client';
import type { AnswerPayload } from '@/lib/scoring/payload';
import { useId, useRef, useState, type PointerEvent } from 'react';
import { AnswerShape, tileColor } from './answer-shape';

type InputProps<Q> = {
  question: Q;
  disabled: boolean;
  submitting: boolean;
  onSubmit: (payload: AnswerPayload) => void;
};

type ChoiceQuestion = Extract<PublicQuestion, { options: unknown }>;
type PuzzleQuestion = Extract<PublicQuestion, { type: 'puzzle' }>;
type SliderQuestion = Extract<PublicQuestion, { type: 'slider' }>;

/** single_choice / true_false: one tap sends the answer. */
export function SingleChoiceInput({
  question,
  disabled,
  onSubmit,
}: InputProps<ChoiceQuestion>) {
  const type = question.type === 'true_false' ? 'true_false' : 'single_choice';
  return (
    <div
      role="group"
      aria-label={question.text}
      className={cn(
        'grid flex-1 gap-3',
        question.options.length === 2
          ? 'grid-cols-1 sm:grid-cols-2'
          : 'grid-cols-2',
      )}
    >
      {question.options.map((option, index) => (
        <button
          key={option.id}
          type="button"
          disabled={disabled}
          onClick={() => onSubmit({ type, optionId: option.id })}
          className={cn(
            'flex min-h-24 cursor-pointer items-center gap-3 rounded-2xl p-4 text-start text-lg font-bold text-white shadow-md transition-transform',
            'hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60',
            tileColor(index),
          )}
        >
          <AnswerShape index={index} />
          <span className="break-words">{option.text}</span>
        </button>
      ))}
    </div>
  );
}

/** multi_choice: checkboxes, then Submit. */
export function MultiChoiceInput({
  question,
  disabled,
  submitting,
  onSubmit,
}: InputProps<ChoiceQuestion>) {
  const { t } = useI18n();
  const [selected, setSelected] = useState<string[]>([]);
  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );

  return (
    <form
      className="flex flex-1 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (selected.length > 0)
          onSubmit({ type: 'multi_choice', optionIds: selected });
      }}
    >
      <fieldset className="grid grid-cols-2 gap-3" disabled={disabled}>
        <legend className="mb-2 font-semibold text-muted-foreground">
          {t.player.selectAll}
        </legend>
        {question.options.map((option, index) => {
          const checked = selected.includes(option.id);
          return (
            <label
              key={option.id}
              className={cn(
                'relative flex min-h-24 cursor-pointer items-center gap-3 rounded-2xl p-4 text-lg font-bold text-white shadow-md transition',
                'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring',
                tileColor(index),
                checked ? 'ring-4 ring-foreground ring-offset-2' : 'opacity-85',
              )}
            >
              <input
                type="checkbox"
                className="size-6 shrink-0 accent-white"
                checked={checked}
                onChange={() => toggle(option.id)}
              />
              <AnswerShape index={index} className="size-6" />
              <span className="break-words">{option.text}</span>
            </label>
          );
        })}
      </fieldset>
      <div className="flex items-center justify-between gap-3">
        <span aria-live="polite" className="text-muted-foreground">
          {t.player.selected(selected.length)}
        </span>
        <Button
          type="submit"
          size="lg"
          disabled={disabled || selected.length === 0}
          loading={submitting}
        >
          {submitting ? t.player.submitting : t.player.submit}
        </Button>
      </div>
    </form>
  );
}

/** puzzle: reorder with up/down buttons (or drag on touch/mouse), then Submit. */
export function PuzzleInput({
  question,
  disabled,
  submitting,
  onSubmit,
}: InputProps<PuzzleQuestion>) {
  const { t } = useI18n();
  const [order, setOrder] = useState(question.items);
  const [announcement, setAnnouncement] = useState('');
  const [dragging, setDragging] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setOrder(next);
    setAnnouncement(`${item.text}: ${to + 1} / ${next.length}`);
  };

  const onPointerMove = (event: PointerEvent<HTMLLIElement>) => {
    if (!dragging || !listRef.current) return;
    const rows = Array.from(listRef.current.children) as HTMLElement[];
    const target = rows.findIndex((row) => {
      const rect = row.getBoundingClientRect();
      return event.clientY >= rect.top && event.clientY <= rect.bottom;
    });
    const from = order.findIndex((item) => item.id === dragging);
    if (target !== -1 && target !== from) move(from, target);
  };

  return (
    <form
      className="flex flex-1 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({ type: 'puzzle', order: order.map((item) => item.id) });
      }}
    >
      <p className="font-semibold text-muted-foreground">
        {t.player.puzzleHint}
      </p>
      <ol ref={listRef} className="flex flex-col gap-2">
        {order.map((item, index) => (
          <li
            key={item.id}
            onPointerMove={onPointerMove}
            onPointerUp={() => setDragging(null)}
            onPointerCancel={() => setDragging(null)}
            className={cn(
              'flex items-center gap-2 rounded-xl border-2 bg-card p-2 ps-3 shadow-sm transition-shadow',
              dragging === item.id
                ? 'border-primary shadow-lg'
                : 'border-border',
            )}
          >
            <span
              aria-hidden="true"
              onPointerDown={(event) => {
                if (disabled) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                setDragging(item.id);
              }}
              className="flex size-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg bg-muted font-bold text-muted-foreground"
            >
              {index + 1}
            </span>
            <span className="flex-1 text-lg font-semibold break-words">
              {item.text}
            </span>
            <Button
              variant="outline"
              size="icon"
              disabled={disabled || index === 0}
              aria-label={t.player.moveUp(item.text)}
              onClick={() => move(index, index - 1)}
            >
              <span aria-hidden="true">▲</span>
            </Button>
            <Button
              variant="outline"
              size="icon"
              disabled={disabled || index === order.length - 1}
              aria-label={t.player.moveDown(item.text)}
              onClick={() => move(index, index + 1)}
            >
              <span aria-hidden="true">▼</span>
            </Button>
          </li>
        ))}
      </ol>
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
      <Button
        type="submit"
        size="lg"
        disabled={disabled}
        loading={submitting}
        className="self-end"
      >
        {submitting ? t.player.submitting : t.player.submit}
      </Button>
    </form>
  );
}

const decimals = (step: number) => {
  const text = String(step);
  return text.includes('.') ? text.split('.')[1].length : 0;
};

export function formatSliderValue(
  value: number,
  step: number,
  unit: string | null,
) {
  const fixed = value.toFixed(decimals(step));
  return unit ? `${fixed} ${unit}` : fixed;
}

/** slider: range input with unit, then Submit. */
export function SliderInput({
  question,
  disabled,
  submitting,
  onSubmit,
}: InputProps<SliderQuestion>) {
  const { t } = useI18n();
  const id = useId();
  const { min, max, step, unit } = question.slider;
  const midpoint = min + Math.round((max - min) / 2 / step) * step;
  const [value, setValue] = useState(midpoint);
  const label = formatSliderValue(value, step, unit);

  return (
    <form
      className="flex flex-1 flex-col justify-center gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({
          type: 'slider',
          value: Number(value.toFixed(decimals(step))),
        });
      }}
    >
      <label htmlFor={id} className="font-semibold text-muted-foreground">
        {t.player.sliderLabel}
      </label>
      <output
        htmlFor={id}
        className="text-center text-5xl font-bold tabular-nums"
        aria-live="polite"
      >
        {label}
      </output>
      <input
        id={id}
        type="range"
        dir="ltr"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={label}
        onChange={(event) => setValue(Number(event.target.value))}
        className="h-3 w-full cursor-pointer accent-primary"
      />
      <div
        className="flex justify-between text-sm text-muted-foreground tabular-nums"
        dir="ltr"
      >
        <span>{formatSliderValue(min, step, unit)}</span>
        <span>{formatSliderValue(max, step, unit)}</span>
      </div>
      <Button
        type="submit"
        size="lg"
        disabled={disabled}
        loading={submitting}
        className="self-end"
      >
        {submitting ? t.player.submitting : t.player.submit}
      </Button>
    </form>
  );
}

export function QuestionInput(props: InputProps<PublicQuestion>) {
  const { question } = props;
  switch (question.type) {
    case 'single_choice':
    case 'true_false':
      return <SingleChoiceInput {...props} question={question} />;
    case 'multi_choice':
      return <MultiChoiceInput {...props} question={question} />;
    case 'puzzle':
      return <PuzzleInput {...props} question={question} />;
    case 'slider':
      return <SliderInput {...props} question={question} />;
  }
}
