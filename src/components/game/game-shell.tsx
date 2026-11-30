'use client';

import { Logo } from '@/components/logo';
import { cn } from '@/components/ui/cn';
import type { ChannelStatus } from '@/lib/realtime/use-game-channel';
import type { ReactNode } from 'react';
import { ConnectionBanner } from './connection-banner';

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
          <Logo className="h-8 w-auto shrink-0 text-foreground" />
          <span aria-hidden="true" className="text-muted-foreground">
            ·
          </span>
          <h1 className="truncate font-kufam font-semibold">{title}</h1>
        </div>
        {aside ? <div className="flex items-center gap-2">{aside}</div> : null}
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
