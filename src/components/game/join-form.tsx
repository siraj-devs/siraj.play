'use client';

import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { postJson } from '@/lib/api-client';
import type { ApiErrorCode } from '@/lib/game/types';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';

const PIN_LENGTH = 6;

const ERRORS: Partial<Record<ApiErrorCode | 'network', string>> = {
  invalid_pin: 'الرمز غير صحيح أو أن اللعبة غير متاحة.',
  rate_limited: 'محاولات كثيرة، انتظر قليلًا ثم حاول مجددًا.',
  kicked: 'تمت إزالتك من هذه اللعبة.',
  game_full: 'اللعبة ممتلئة.',
  forbidden: 'غير مسموح.',
  server_error: 'حدث خطأ، حاول مرة أخرى.',
  network: 'تعذّر الاتصال بالخادم.',
};

export function JoinForm({ signedIn }: { signedIn: boolean }) {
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
    if (!signedIn) {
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
    setError(ERRORS[result.error] ?? 'حدث خطأ، حاول مرة أخرى.');
  };

  // Back from login (or scanned QR) with ?pin=… and a session: join right away.
  useEffect(() => {
    if (autoJoined.current || !signedIn || initialPin.length !== PIN_LENGTH)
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
        رمز اللعبة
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
        className="h-20 text-center! text-5xl! font-bold! tracking-[0.3em]! tabular-nums!"
      />
      <p id={hintId} className="text-center text-sm text-muted-foreground">
        أدخل الرمز المكوّن من 6 أرقام الظاهر على الشاشة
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
        {pending ? 'جارٍ الانضمام…' : 'انضمام'}
      </Button>
    </form>
  );
}
