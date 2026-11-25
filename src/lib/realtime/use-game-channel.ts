'use client';

import env from '@/env';
import { RealtimeClient } from '@supabase/realtime-js';
import { useEffect, useRef, useState } from 'react';
import { GAME_EVENT_TYPES, gameChannel, type GameEvent } from './events';

let client: RealtimeClient | null = null;

function getClient(): RealtimeClient {
  client ??= new RealtimeClient(`${env.NEXT_PUBLIC_SUPABASE_URL}/realtime/v1`, {
    params: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY },
  });
  return client;
}

function isGameEvent(value: unknown): value is GameEvent {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    GAME_EVENT_TYPES.includes((value as { type: GameEvent['type'] }).type)
  );
}

export type ChannelStatus = 'connecting' | 'connected' | 'disconnected';

/**
 * Listen-only subscription to `game:{gameId}`. Calls `onResync` whenever the
 * channel (re)subscribes, the tab becomes visible again, the browser comes
 * back online, and every few seconds while disconnected, so a client never
 * stays out of date after missing events.
 */
export function useGameChannel(
  gameId: string,
  {
    onEvent,
    onResync,
  }: { onEvent: (event: GameEvent) => void; onResync: () => void },
): ChannelStatus {
  const [status, setStatus] = useState<ChannelStatus>('connecting');
  const handlers = useRef({ onEvent, onResync });

  useEffect(() => {
    handlers.current = { onEvent, onResync };
  });

  useEffect(() => {
    const channel = getClient().channel(gameChannel(gameId), {
      config: { broadcast: { self: false, ack: false } },
    });

    channel.on(
      'broadcast',
      { event: '*' },
      (message: { payload?: unknown }) => {
        if (isGameEvent(message.payload))
          handlers.current.onEvent(message.payload);
      },
    );

    channel.subscribe((state) => {
      if (state === 'SUBSCRIBED') {
        setStatus('connected');
        handlers.current.onResync();
      } else if (
        state === 'CHANNEL_ERROR' ||
        state === 'TIMED_OUT' ||
        state === 'CLOSED'
      ) {
        setStatus('disconnected');
      }
    });

    const resync = () => handlers.current.onResync();
    const onVisible = () => {
      if (document.visibilityState === 'visible') resync();
    };
    window.addEventListener('online', resync);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.removeEventListener('online', resync);
      document.removeEventListener('visibilitychange', onVisible);
      void getClient().removeChannel(channel);
    };
  }, [gameId]);

  useEffect(() => {
    if (status !== 'disconnected') return;
    const timer = setInterval(() => handlers.current.onResync(), 5000);
    return () => clearInterval(timer);
  }, [status]);

  return status;
}
