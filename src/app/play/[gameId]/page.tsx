import { PageLoading } from '@/components/game/page-loading';
import { PlayerGame } from '@/components/game/player-game';
import { buttonClasses } from '@/components/ui/button';
import { buildStateView, resolveViewer } from '@/lib/game/state';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';

export default function PlayPage({ params }: PageProps<'/play/[gameId]'>) {
  return (
    <Suspense fallback={<PageLoading />}>
      <PlayLoader params={params} />
    </Suspense>
  );
}

async function PlayLoader({
  params,
}: {
  params: PageProps<'/play/[gameId]'>['params'];
}) {
  const { gameId } = await params;
  const resolved = await resolveViewer(gameId);

  if (!resolved.ok) {
    if (resolved.error === 'unauthenticated') {
      redirect(`/login?next=${encodeURIComponent(`/play/${gameId}`)}`);
    }
    if (resolved.error === 'not_found') notFound();
    if (resolved.error === 'forbidden') redirect('/');
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="font-kufam text-2xl font-bold">تمت إزالتك</h1>
        <p className="text-muted-foreground">تمت إزالتك من هذه اللعبة.</p>
        <Link href="/" className={buttonClasses({ variant: 'outline' })}>
          العودة للرئيسية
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
