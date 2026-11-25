'use client';

import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { postJson } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n/client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';

const PIN_LENGTH = 6;

export function JoinForm({ signedInAs }: { signedInAs: string | null }) {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialPin = (searchParams.get('pin') ?? '')
    .replace(/\D/g, '')
    .slice(0, PIN_LENGTH);
  const [pin, setPin] = useState(initialPin);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const autoJoined = useRef(false);
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();

  const join = async (value: string) => {
    if (value.length !== PIN_LENGTH || pending) return;
    if (!signedInAs) {
      router.push(`/login?next=${encodeURIComponent(`/?pin=${value}`)}`);
      return;
    }
    setPending(true);
    setError(null);
    const result = await postJson<{ gameId: string }>('/api/join', {
      pin: value,
    });
    if (result.ok) {
      router.push(`/play/${result.data.gameId}`);
      return;
    }
    setPending(false);
    if (result.error === 'unauthenticated') {
      router.push(`/login?next=${encodeURIComponent(`/?pin=${value}`)}`);
      return;
    }
    setError(t.errors[result.error]);
  };

  // Back from login (or scanned QR) with ?pin=… and a session: join right away.
  useEffect(() => {
    if (autoJoined.current || !signedInAs || initialPin.length !== PIN_LENGTH)
      return;
    autoJoined.current = true;
    void join(initialPin);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  return (
    <form
      className="flex w-full flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void join(pin);
      }}
    >
      <Label htmlFor={inputId} className="text-center text-lg">
        {t.home.pinLabel}
      </Label>
      <Input
        id={inputId}
        dir="ltr"
        inputMode="numeric"
        autoComplete="off"
        pattern="[0-9]{6}"
        maxLength={PIN_LENGTH}
        placeholder="000000"
        value={pin}
        autoFocus
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        aria-invalid={error ? true : undefined}
        onChange={(event) => {
          setPin(event.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH));
          setError(null);
        }}
        className="h-20 text-center text-5xl font-bold tracking-[0.3em] tabular-nums"
      />
      <p id={hintId} className="text-center text-sm text-muted-foreground">
        {t.home.pinHint}
      </p>
      <p
        id={errorId}
        role="alert"
        className="min-h-6 text-center font-semibold text-destructive"
      >
        {error}
      </p>
      <Button
        type="submit"
        size="xl"
        disabled={pin.length !== PIN_LENGTH}
        loading={pending}
      >
        {pending ? t.home.joining : t.home.join}
      </Button>
      {signedInAs && (
        <p className="text-center text-sm text-muted-foreground">
          {t.home.signedInAs(signedInAs)}
        </p>
      )}
    </form>
  );
}
