'use client';

import { cn } from '@/components/ui/cn';
import { useI18n } from '@/lib/i18n/client';

const ANNOUNCE_AT = new Set([30, 20, 10, 5, 3, 2, 1, 0]);

/**
 * Countdown ring. The visible number updates every second; screen readers only
 * hear a few milestones so the announcements stay useful.
 */
export function Countdown({
  remainingMs,
  totalMs,
  size = 'md',
}: {
  remainingMs: number;
  totalMs: number;
  size?: 'md' | 'lg';
}) {
  const { t } = useI18n();
  const seconds = Math.ceil(remainingMs / 1000);
  const fraction = totalMs > 0 ? Math.min(1, remainingMs / totalMs) : 0;
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const urgent = seconds <= 5;

  return (
    <div
      className={cn('relative shrink-0', size === 'lg' ? 'size-32' : 'size-20')}
    >
      <svg
        viewBox="0 0 100 100"
        className="size-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="50"
          cy="50"
          r={radius}
          className="fill-none stroke-muted"
          strokeWidth="8"
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fraction)}
          className={cn(
            'fill-none transition-[stroke-dashoffset] duration-300 ease-linear',
            urgent ? 'stroke-destructive' : 'stroke-primary',
          )}
        />
      </svg>
      <span
        aria-hidden="true"
        className={cn(
          'absolute inset-0 flex items-center justify-center font-bold tabular-nums',
          size === 'lg' ? 'text-5xl' : 'text-3xl',
          urgent && 'text-destructive',
        )}
      >
        {seconds}
      </span>
      <span
        className="sr-only"
        role="timer"
        aria-live="polite"
        aria-atomic="true"
      >
        {ANNOUNCE_AT.has(seconds)
          ? `${t.player.timeLeft}: ${t.common.seconds(seconds)}`
          : ''}
      </span>
    </div>
  );
}
