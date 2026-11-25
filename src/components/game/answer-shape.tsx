import { cn } from '@/components/ui/cn';

const TILE_COLORS = [
  'bg-answer-1',
  'bg-answer-2',
  'bg-answer-3',
  'bg-answer-4',
  'bg-answer-5',
  'bg-answer-6',
] as const;

export const tileColor = (index: number) =>
  TILE_COLORS[index % TILE_COLORS.length];

const SHAPES = [
  <polygon key="triangle" points="12,3 22,21 2,21" />,
  <polygon key="diamond" points="12,2 22,12 12,22 2,12" />,
  <circle key="circle" cx="12" cy="12" r="10" />,
  <rect key="square" x="3" y="3" width="18" height="18" rx="2" />,
  <polygon
    key="star"
    points="12,2 15,9 22,9.5 16.5,14 18.5,21 12,17 5.5,21 7.5,14 2,9.5 9,9"
  />,
  <polygon key="hexagon" points="6,3 18,3 23,12 18,21 6,21 1,12" />,
];

/** Shape marker so answers are distinguishable without colour. */
export function AnswerShape({
  index,
  className,
}: {
  index: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn('size-7 shrink-0 fill-white', className)}
    >
      {SHAPES[index % SHAPES.length]}
    </svg>
  );
}
