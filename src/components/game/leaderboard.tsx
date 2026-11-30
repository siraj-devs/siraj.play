import { Avatar } from '@/components/ui/avatar';
import { cn } from '@/components/ui/cn';
import type { LeaderboardEntry } from '@/lib/game/types';

export function Leaderboard({
  entries,
  highlightId,
  large = false,
  label,
}: {
  entries: LeaderboardEntry[];
  highlightId?: string;
  large?: boolean;
  label: string;
}) {
  return (
    <ol aria-label={label} className="flex w-full flex-col gap-2">
      {entries.map((entry, index) => (
        <li
          key={entry.id}
          style={{ animationDelay: `${index * 60}ms` }}
          className={cn(
            'flex animate-slide-up items-center gap-3 rounded-xl border bg-card px-4 shadow-sm',
            large ? 'py-4 text-2xl' : 'py-3 text-lg',
            entry.id === highlightId
              ? 'border-brand-800 ring-2 ring-brand-600'
              : 'border-border',
          )}
        >
          <span
            className={cn(
              'flex shrink-0 items-center justify-center rounded-full font-bold tabular-nums',
              large ? 'size-12' : 'size-9',
              entry.rank === 1
                ? 'bg-warning text-foreground'
                : entry.rank <= 3
                  ? 'bg-secondary text-secondary-foreground'
                  : 'bg-muted',
            )}
          >
            {entry.rank}
          </span>
          <Avatar
            src={entry.avatarUrl}
            name={entry.displayName}
            className={large ? 'size-12' : undefined}
          />
          <span className="min-w-0 flex-1 truncate font-semibold">
            {entry.displayName}
          </span>
          <span className="font-bold tabular-nums" dir="ltr">
            {entry.score.toLocaleString('en')}
          </span>
        </li>
      ))}
    </ol>
  );
}
