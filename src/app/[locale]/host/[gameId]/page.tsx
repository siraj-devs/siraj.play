import { HostGame } from '@/components/game/host-game';
import { PageLoading } from '@/components/game/page-loading';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import env from '@/env';
import { buildStateView, resolveViewer } from '@/lib/game/state';
import { getDictionary, isLocale } from '@/lib/i18n';
import { Suspense } from 'react';

export default function HostPage({
  params,
}: PageProps<'/[locale]/host/[gameId]'>) {
  return (
    <Suspense fallback={<PageLoading />}>
      <HostLoader params={params} />
    </Suspense>
  );
}

async function HostLoader({
  params,
}: {
  params: PageProps<'/[locale]/host/[gameId]'>['params'];
}) {
  const { locale, gameId } = await params;
  const t = getDictionary(isLocale(locale) ? locale : 'ar');
  const resolved = await resolveViewer(gameId);

  if (!resolved.ok || resolved.viewer.role !== 'host') {
    return (
      <main className="flex min-h-dvh items-center justify-center p-6">
        <Card className="max-w-lg text-center">
          <CardHeader>
            <CardTitle className="text-2xl">{t.host.noAccessTitle}</CardTitle>
            <CardDescription className="text-base">
              {t.host.noAccessBody}
            </CardDescription>
          </CardHeader>
          <CardContent />
        </Card>
      </main>
    );
  }

  return (
    <HostGame
      initial={await buildStateView(resolved.game, resolved.viewer)}
      joinUrl={env.APP_URL}
    />
  );
}
