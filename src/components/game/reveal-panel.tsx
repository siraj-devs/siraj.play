'use client';

import { cn } from '@/components/ui/cn';
import type { PublicQuestion, QuestionReveal } from '@/lib/game/types';
import { useI18n } from '@/lib/i18n/client';
import { AnswerShape, tileColor } from './answer-shape';
import { formatSliderValue } from './question-inputs';

/** Host view of a closed question: correct answer and answer distribution. */
export function RevealPanel({
  question,
  reveal,
}: {
  question: PublicQuestion;
  reveal: QuestionReveal;
}) {
  const { t } = useI18n();
  const { distribution } = reveal;

  return (
    <div className="flex flex-col gap-6">
      {'options' in question && distribution.optionCounts && (
        <ChoiceDistribution
          options={question.options}
          counts={distribution.optionCounts}
          correct={new Set(reveal.correctOptionIds ?? [])}
        />
      )}

      {question.type === 'puzzle' && reveal.correctOrder && (
        <div>
          <h3 className="mb-3 text-2xl font-bold">{t.host.correctOrder}</h3>
          <ol className="flex flex-col gap-2">
            {reveal.correctOrder.map((item, index) => (
              <li
                key={item.id}
                className="flex items-center gap-3 rounded-xl bg-success/15 p-3 text-2xl font-semibold"
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-success font-bold text-success-foreground">
                  {index + 1}
                </span>
                {item.text}
              </li>
            ))}
          </ol>
        </div>
      )}

      {question.type === 'slider' && reveal.slider && (
        <SliderDistribution
          values={distribution.sliderValues ?? []}
          slider={question.slider}
          correctValue={reveal.slider.correctValue}
          tolerance={reveal.slider.tolerance}
        />
      )}

      <p className="text-xl font-semibold text-muted-foreground">
        {t.host.distribution(
          distribution.correct,
          distribution.partial,
          distribution.wrong,
        )}
      </p>
      {reveal.explanation && (
        <p className="rounded-xl bg-muted p-4 text-xl">{reveal.explanation}</p>
      )}
    </div>
  );
}

function ChoiceDistribution({
  options,
  counts,
  correct,
}: {
  options: { id: string; text: string }[];
  counts: Record<string, number>;
  correct: Set<string>;
}) {
  const { t } = useI18n();
  const max = Math.max(1, ...Object.values(counts));
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {options.map((option, index) => {
        const isCorrect = correct.has(option.id);
        const count = counts[option.id] ?? 0;
        return (
          <li
            key={option.id}
            className={cn(
              'relative flex items-center gap-3 overflow-hidden rounded-2xl p-4 text-2xl font-bold text-white',
              tileColor(index),
              !isCorrect && 'opacity-45',
            )}
          >
            <span
              aria-hidden="true"
              className="absolute inset-y-0 start-0 bg-black/20"
              style={{ width: `${(count / max) * 100}%` }}
            />
            <AnswerShape index={index} className="relative" />
            <span className="relative flex-1 break-words">{option.text}</span>
            {isCorrect && (
              <span className="relative rounded-full bg-white px-3 py-1 text-base text-foreground">
                ✓ <span className="sr-only">{t.host.correctAnswer}</span>
              </span>
            )}
            <span className="relative tabular-nums">{count}</span>
          </li>
        );
      })}
    </ul>
  );
}

function SliderDistribution({
  values,
  slider,
  correctValue,
  tolerance,
}: {
  values: number[];
  slider: { min: number; max: number; step: number; unit: string | null };
  correctValue: number;
  tolerance: number;
}) {
  const { t } = useI18n();
  const range = slider.max - slider.min || 1;
  const at = (value: number) => `${((value - slider.min) / range) * 100}%`;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-3xl font-bold">
        {t.host.correctValue(
          formatSliderValue(correctValue, slider.step, slider.unit),
        )}{' '}
        {tolerance > 0 && (
          <span className="text-xl text-muted-foreground">
            {t.host.tolerance(
              formatSliderValue(tolerance, slider.step, slider.unit),
            )}
          </span>
        )}
      </p>
      <div
        dir="ltr"
        className="relative h-16 rounded-xl bg-muted"
        aria-hidden="true"
      >
        <span
          className="absolute inset-y-0 bg-success/25"
          style={{
            left: at(correctValue - tolerance),
            right: `calc(100% - ${at(correctValue + tolerance)})`,
          }}
        />
        <span
          className="absolute inset-y-0 w-1 bg-success"
          style={{ left: at(correctValue) }}
        />
        {values.map((value, index) => (
          <span
            key={index}
            className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/70"
            style={{ left: at(value) }}
          />
        ))}
      </div>
      <div
        dir="ltr"
        className="flex justify-between text-muted-foreground tabular-nums"
      >
        <span>{formatSliderValue(slider.min, slider.step, slider.unit)}</span>
        <span>{formatSliderValue(slider.max, slider.step, slider.unit)}</span>
      </div>
    </div>
  );
}
