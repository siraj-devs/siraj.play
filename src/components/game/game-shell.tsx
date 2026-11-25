'use client';

import { cn } from '@/components/ui/cn';
import { useI18n } from '@/lib/i18n/client';
import type { ChannelStatus } from '@/lib/realtime/use-game-channel';
import type { ReactNode } from 'react';
import { ConnectionBanner } from './connection-banner';
import { LanguageToggle } from './language-toggle';

export function GameShell({
  title,
  connection,
  children,
  wide = false,
  aside,
}: {
  title: string;
  connection: ChannelStatus;
  children: ReactNode;
  wide?: boolean;
  aside?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-dvh flex-col">
      <ConnectionBanner status={connection} />
      <header
        className={cn(
          'mx-auto flex w-full items-center justify-between gap-3 px-4 py-3',
          wide ? 'max-w-7xl' : 'max-w-xl',
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-bold text-primary">{t.appName}</span>
          <span aria-hidden="true" className="text-muted-foreground">
            ·
          </span>
          <h1 className="truncate font-semibold">{title}</h1>
        </div>
        <div className="flex items-center gap-2">
          {aside}
          <LanguageToggle />
        </div>
      </header>
      <main
        className={cn(
          'mx-auto flex w-full flex-1 flex-col px-4 pb-6',
          wide ? 'max-w-7xl' : 'max-w-xl',
        )}
      >
        {children}
      </main>
    </div>
  );
}
