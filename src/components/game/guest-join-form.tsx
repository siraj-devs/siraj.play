'use client';

import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { postJson } from '@/lib/api-client';
import type { ApiErrorCode } from '@/lib/game/types';
import { NICKNAME_MAX } from '@/lib/nickname';
import { useRouter, useSearchParams } from 'next/navigation';
import { useId, useState } from 'react';

const ERRORS: Partial<Record<ApiErrorCode | 'network', string>> = {
  bad_request: 'طلب غير صالح.',
  unauthenticated: 'يجب تسجيل الدخول أولًا.',
  forbidden: 'غير مسموح.',
  not_found: 'اللعبة غير موجودة.',
  invalid_pin: 'الرمز غير صحيح أو أن اللعبة غير متاحة.',
  rate_limited: 'محاولات كثيرة، انتظر قليلًا ثم حاول مجددًا.',
  nickname_invalid: 'الاسم المستعار غير صالح.',
  nickname_taken: 'هذا الاسم مستخدم بالفعل.',
  not_joinable: 'لا يمكن الانضمام الآن.',
  game_full: 'اللعبة ممتلئة.',
  pending_full: 'طلبات الانضمام كثيرة الآن، حاول لاحقًا.',
  server_error: 'حدث خطأ، حاول مرة أخرى.',
  network: 'تعذّر الاتصال بالخادم.',
};

export function GuestJoinForm() {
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
        الرمز غير صحيح أو أن اللعبة غير متاحة.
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
        setError(
          ERRORS[result.error] ?? 'حدث خطأ، حاول مرة أخرى.',
        );
      }}
    >
      <Label htmlFor={inputId}>الاسم المستعار</Label>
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
        من حرفين إلى ٢٠ حرفًا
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
        {pending ? 'جارٍ الإرسال…' : 'إرسال الطلب'}
      </Button>
    </form>
  );
}