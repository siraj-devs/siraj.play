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
import { Suspense } from 'react';

export default function HostPage({ params }: PageProps<'/host/[gameId]'>) {
  return (
    <Suspense fallback={<PageLoading />}>
      <HostLoader params={params} />
    </Suspense>
  );
}

async function HostLoader({
  params,
}: {
  params: PageProps<'/host/[gameId]'>['params'];
}) {
  const { gameId } = await params;
  const resolved = await resolveViewer(gameId);

  if (!resolved.ok || resolved.viewer.role !== 'host') {
    return (
      <main className="flex min-h-dvh items-center justify-center p-6">
        <Card className="max-w-lg text-center">
          <CardHeader>
            <CardTitle className="text-2xl">رابط المضيف غير صالح</CardTitle>
            <CardDescription className="text-base">
              انتهت صلاحية الرابط. افتح اللعبة من جديد من لوحة التحكم للحصول
              على رابط جديد.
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
