import { cn } from './cn';

/** Small avatar with an initial as fallback. Decorative: names are shown next to it. */
export function Avatar({
  src,
  name,
  className,
}: {
  src: string | null;
  name: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary font-bold text-secondary-foreground',
        className,
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote avatars from 42/Discord CDNs
        <img
          src={src}
          alt=""
          className="size-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}
