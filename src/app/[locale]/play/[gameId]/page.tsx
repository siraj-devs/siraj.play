import { PageLoading } from '@/components/game/page-loading';
import { PlayerGame } from '@/components/game/player-game';
import { buttonClasses } from '@/components/ui/button';
import { buildStateView, resolveViewer } from '@/lib/game/state';
import { getDictionary, isLocale } from '@/lib/i18n';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';

export default function PlayPage({
  params,
}: PageProps<'/[locale]/play/[gameId]'>) {
  return (
    <Suspense fallback={<PageLoading />}>
      <PlayLoader params={params} />
    </Suspense>
  );
}

async function PlayLoader({
  params,
}: {
  params: PageProps<'/[locale]/play/[gameId]'>['params'];
}) {
  const { locale, gameId } = await params;
  const t = getDictionary(isLocale(locale) ? locale : 'ar');
  const resolved = await resolveViewer(gameId);

  if (!resolved.ok) {
    if (resolved.error === 'unauthenticated') {
      redirect(`/login?next=${encodeURIComponent(`/play/${gameId}`)}`);
    }
    if (resolved.error === 'not_found') notFound();
    if (resolved.error === 'forbidden') redirect('/');
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-2xl font-bold">{t.player.kickedTitle}</h1>
        <p className="text-muted-foreground">{t.errors.kicked}</p>
        <Link href="/" className={buttonClasses({ variant: 'outline' })}>
          {t.player.backHome}
        </Link>
      </div>
    );
  }
  if (resolved.viewer.role === 'host') redirect(`/host/${gameId}`);

  return (
    <PlayerGame
      initial={await buildStateView(resolved.game, resolved.viewer)}
    />
  );
}
