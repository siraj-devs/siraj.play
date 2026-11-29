'use client';

import { getJson } from '@/lib/api-client';
import { applyGameEvent, RESYNC_EVENTS } from '@/lib/game/reducer';
import type { GameStateView, GameStatus } from '@/lib/game/types';
import type { GameEvent } from '@/lib/realtime/events';
import { useGameChannel } from '@/lib/realtime/use-game-channel';
import { useCallback, useEffect, useRef, useState } from 'react';

const STATUS_ORDER: Record<GameStatus, number> = {
  lobby: 0,
  question: 1,
  reveal: 2,
  leaderboard: 3,
  finished: 4,
};

/** Monotonic position in the game, to drop resync responses that are older. */
const progress = (view: GameStateView) =>
  view.status === 'finished'
    ? Number.MAX_SAFE_INTEGER
    : (view.questionIndex ?? -1) * 10 + STATUS_ORDER[view.status];

export function useGameState(initial: GameStateView) {
  const [state, setState] = useState(initial);
  const [kicked, setKicked] = useState(false);
  const stateRef = useRef(initial);
  const offsetRef = useRef(0);
  const eventSeq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gameId = initial.gameId;

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    offsetRef.current = initial.serverTime - Date.now();
  }, [initial.serverTime]);

  const resync = useCallback(async () => {
    const startedAt = eventSeq.current;
    const result = await getJson<GameStateView>(`/api/games/${gameId}/state`);
    if (!result.ok) {
      if (result.error === 'kicked') setKicked(true);
      return;
    }
    const view = result.data;
    offsetRef.current = view.serverTime - Date.now();
    if (
      startedAt === eventSeq.current ||
      progress(view) >= progress(stateRef.current)
    ) {
      stateRef.current = view;
      setState(view);
    }
  }, [gameId]);

  const scheduleResync = useCallback(
    (delayMs: number) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void resync(), delayMs);
    },
    [resync],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const onEvent = useCallback(
    (event: GameEvent) => {
      if (event.type === 'question_started') {
        offsetRef.current = event.serverTime - Date.now();
      }
      if (
        event.type === 'player_left' &&
        event.playerId === stateRef.current.me?.playerId
      ) {
        setKicked(true);
      }
      const next = applyGameEvent(stateRef.current, event);
      if (next !== stateRef.current) {
        stateRef.current = next;
        setState(next);
      }
      if (RESYNC_EVENTS.has(event.type)) {
        eventSeq.current += 1;
        // Spread player refetches so a transition doesn't hit /state all at once.
        const jitter =
          stateRef.current.role === 'host' ? 100 : 150 + Math.random() * 650;
        scheduleResync(jitter);
      }
    },
    [scheduleResync],
  );

  const connection = useGameChannel(gameId, {
    onEvent,
    onResync: () => void resync(),
  });

  // Pending guests poll /state every 2s as a fallback to realtime.
  const guestStatus = state.me?.status;
  useEffect(() => {
    if (guestStatus !== 'pending') return;
    const interval = setInterval(() => void resync(), 2000);
    return () => clearInterval(interval);
  }, [guestStatus, resync]);

  /** Server time now (epoch ms), corrected by the measured clock offset. */
  const serverNow = useCallback(() => Date.now() + offsetRef.current, []);

  const update = useCallback(
    (updater: (view: GameStateView) => GameStateView) => {
      const next = updater(stateRef.current);
      stateRef.current = next;
      setState(next);
    },
    [],
  );

  return { state, update, kicked, connection, resync, serverNow };
}

/** Milliseconds left until `deadline` (server clock), refreshed 4× a second. */
export function useRemaining(
  deadline: number | null,
  serverNow: () => number,
): number {
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (deadline === null) return;
    const tick = () => setRemaining(Math.max(0, deadline - serverNow()));
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [deadline, serverNow]);
  return deadline === null ? 0 : remaining;
}
