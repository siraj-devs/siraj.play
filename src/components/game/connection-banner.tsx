'use client';

import type { ChannelStatus } from '@/lib/realtime/use-game-channel';

export function ConnectionBanner({ status }: { status: ChannelStatus }) {
  return (
    <div role="status" aria-live="polite" className="contents">
      {status === 'disconnected' && (
        <p className="bg-warning px-4 py-2 text-center text-sm font-semibold text-foreground">
          انقطع الاتصال، نحاول إعادة الاتصال…
        </p>
      )}
    </div>
  );
}
