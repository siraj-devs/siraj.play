'use client';

import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { postJson } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n/client';
import { NICKNAME_MAX } from '@/lib/nickname';
import { useRouter, useSearchParams } from 'next/navigation';
import { useId, useState } from 'react';

export function GuestJoinForm() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const pinFromQuery = (params.get('pin') ?? '').replace(/\D/g, '').slice(0, 6);
  const next = params.get('next') ?? '';
  const pinFromNext = (() => {
    try {
      return (new URL(next, 'http://local').searchParams.get('pin') ?? '')
        .replace(/\D/g, '')
        .slice(0, 6);
    } catch {
      return '';
    }
  })();
  const pin = pinFromQuery || pinFromNext;

  const [nickname, setNickname] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();

  if (pin.length !== 6) {
    return (
      <p className="text-center text-muted-foreground">
        {t.errors.invalid_pin}
      </p>
    );
  }

  return (
    <form
      className="flex w-full flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending) return;
        setPending(true);
        setError(null);
        const result = await postJson<{ gameId: string }>('/api/guest/join', {
          pin,
          nickname,
        });
        if (result.ok) {
          router.push(`/play/${result.data.gameId}`);
          return;
        }
        setPending(false);
        setError(t.errors[result.error]);
      }}
    >
      <Label htmlFor={inputId}>{t.guest.nicknameLabel}</Label>
      <Input
        id={inputId}
        autoComplete="nickname"
        maxLength={NICKNAME_MAX}
        value={nickname}
        autoFocus
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        aria-invalid={error ? true : undefined}
        onChange={(event) => {
          setNickname(event.target.value);
          setError(null);
        }}
      />
      <p id={hintId} className="text-sm text-muted-foreground">
        {t.guest.nicknameHint}
      </p>
      <p
        id={errorId}
        role="alert"
        className="min-h-6 font-semibold text-destructive"
      >
        {error}
      </p>
      <Button
        type="submit"
        size="xl"
        loading={pending}
        disabled={!nickname.trim()}
      >
        {pending ? t.guest.submitting : t.guest.submit}
      </Button>
    </form>
  );
}
