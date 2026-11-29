'use client';

import { buttonClasses } from '@/components/ui/button';
import { safeNextPath } from '@/lib/auth/next-path';
import { useI18n } from '@/lib/i18n/client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

const ERROR_KEYS = ['state', 'denied', 'provider'] as const;
type LoginError = (typeof ERROR_KEYS)[number];

function pinFromNext(next: string): string | null {
  try {
    const url = new URL(next, 'http://local');
    const pin = (url.searchParams.get('pin') ?? '').replace(/\D/g, '');
    return pin.length === 6 ? pin : null;
  } catch {
    return null;
  }
}

export function LoginOptions() {
  const { t } = useI18n();
  const params = useSearchParams();
  const nextPath = safeNextPath(params.get('next'));
  const next = encodeURIComponent(nextPath);
  const errorParam = params.get('error');
  const error = ERROR_KEYS.find((key): key is LoginError => key === errorParam);
  const pin = pinFromNext(nextPath) ?? params.get('pin')?.replace(/\D/g, '');
  const guestHref =
    pin && pin.length === 6
      ? `/guest?pin=${pin}`
      : `/guest${nextPath !== '/' ? `?next=${next}` : ''}`;

  return (
    <div className="flex w-full flex-col gap-3">
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-destructive/10 p-3 text-center font-semibold text-destructive"
        >
          {t.login.errors[error]}
        </p>
      )}
      {/* Plain links: the OAuth start is a full-page redirect, not a client navigation. */}
      <a
        href={`/api/auth/42?next=${next}`}
        className={buttonClasses({ size: 'lg', variant: 'dark' })}
      >
        <span aria-hidden="true" className="font-black">
          42
        </span>
        {t.login.with42}
      </a>
      <a
        href={`/api/auth/discord?next=${next}`}
        className={buttonClasses({ size: 'lg', variant: 'discord' })}
      >
        {t.login.withDiscord}
      </a>
      <Link
        href={guestHref}
        className="mt-2 text-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        {t.login.guestLink}
      </Link>
    </div>
  );
}
