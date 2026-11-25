import 'server-only';

import env from '@/env';
import { gameChannel, type GameEvent } from './events';

/**
 * The only way to publish a realtime event. Uses the Supabase Realtime
 * Broadcast HTTP API with the anon key on a public channel.
 *
 * Never throws: clients resync from /state, so a lost event costs a short
 * delay, not correctness.
 */
export async function publish(
  gameId: string,
  ...events: GameEvent[]
): Promise<void> {
  if (events.length === 0) return;
  try {
    const response = await fetch(
      `${env.NEXT_PUBLIC_SUPABASE_URL}/realtime/v1/api/broadcast`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
          Authorization: `Bearer ${env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({
          messages: events.map((event) => ({
            topic: gameChannel(gameId),
            event: event.type,
            payload: event,
            private: false,
          })),
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(3000),
      },
    );
    if (!response.ok) {
      console.error(
        `[realtime] broadcast ${events.map((e) => e.type).join(',')} failed`,
        response.status,
      );
    }
  } catch (error) {
    console.error(
      `[realtime] broadcast ${events.map((e) => e.type).join(',')} failed`,
      error instanceof Error ? error.message : error,
    );
  }
}
