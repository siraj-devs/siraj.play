'use client';

import { buttonClasses } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/client';
import Link from 'next/link';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-bold">{t.notFound}</h1>
      <Link href="/" className={buttonClasses({ variant: 'outline' })}>
        {t.player.backHome}
      </Link>
    </main>
  );
}
