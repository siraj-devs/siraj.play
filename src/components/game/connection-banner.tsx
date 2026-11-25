'use client';

import { useI18n } from '@/lib/i18n/client';
import type { ChannelStatus } from '@/lib/realtime/use-game-channel';

export function ConnectionBanner({ status }: { status: ChannelStatus }) {
  const { t } = useI18n();
  return (
    <div role="status" aria-live="polite" className="contents">
      {status === 'disconnected' && (
        <p className="bg-warning px-4 py-2 text-center text-sm font-semibold text-foreground">
          {t.common.connection.offline}
        </p>
      )}
    </div>
  );
}
