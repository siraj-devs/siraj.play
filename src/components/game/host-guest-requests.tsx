'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getJson, postJson } from '@/lib/api-client';
import type { PendingGuest } from '@/lib/game/types';
import { useEffect, useState } from 'react';

function requestAge(seconds: number) {
  return seconds < 60
    ? `منذ ${seconds} ث`
    : `منذ ${Math.floor(seconds / 60)} د`;
}

export function HostGuestRequests({
  gameId,
  pendingCount,
  onChanged,
}: {
  gameId: string;
  pendingCount: number;
  onChanged: () => void;
}) {
  const [guests, setGuests] = useState<PendingGuest[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (pendingCount <= 0) return;
    let cancelled = false;
    void getJson<{ guests: PendingGuest[] }>(
      `/api/games/${gameId}/guests/pending`,
    ).then((result) => {
      if (!cancelled && result.ok) setGuests(result.data.guests);
    });
    return () => {
      cancelled = true;
    };
  }, [gameId, pendingCount]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  if (pendingCount <= 0) return null;

  const act = async (action: string, playerId?: string) => {
    setBusy(playerId ?? action);
    await postJson(`/api/games/${gameId}/host/${action}`, {
      ...(playerId ? { playerId } : {}),
    });
    setBusy(null);
    const result = await getJson<{ guests: PendingGuest[] }>(
      `/api/games/${gameId}/guests/pending`,
    );
    if (result.ok) setGuests(result.data.guests);
    onChanged();
  };

  return (
    <section
      className="rounded-2xl border border-border bg-card/80 p-4"
      aria-labelledby="guest-requests"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h3
          id="guest-requests"
          className="flex items-center gap-2 font-kufam text-xl font-bold"
        >
          طلبات الانضمام
          <Badge variant="default" className="tabular-nums">
            {pendingCount}
          </Badge>
        </h3>
        {guests.length > 1 && (
          <Button
            size="sm"
            variant="outline"
            loading={busy === 'approve_all_guests'}
            onClick={() => void act('approve_all_guests')}
          >
            قبول الكل
          </Button>
        )}
      </div>
      {guests.length === 0 ? (
        <p className="text-muted-foreground">لا توجد طلبات معلّقة</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {guests.map((guest) => {
            const ageSec = Math.max(
              0,
              Math.floor((now - guest.requestedAt) / 1000),
            );
            return (
              <li
                key={guest.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-background/80 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">{guest.displayName}</p>
                  <p className="text-sm text-muted-foreground">
                    {requestAge(ageSec)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    size="sm"
                    loading={busy === guest.id}
                    onClick={() => void act('approve_guest', guest.id)}
                  >
                    قبول
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy === guest.id}
                    onClick={() => void act('decline_guest', guest.id)}
                  >
                    رفض
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
