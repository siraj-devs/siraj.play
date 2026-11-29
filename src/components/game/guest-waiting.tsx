'use client';

import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { postJson } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n/client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function GuestWaiting({ displayName }: { displayName: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <Spinner className="size-10" />
      <h2 className="text-2xl font-bold">{t.guest.waitingTitle}</h2>
      <p className="text-lg font-semibold">{displayName}</p>
      <p className="text-muted-foreground">{t.guest.waitingBody}</p>
      <Button
        variant="outline"
        loading={pending}
        onClick={async () => {
          setPending(true);
          const result = await postJson('/api/guest/cancel');
          setPending(false);
          if (result.ok || result.error === 'not_found') {
            router.push('/');
            return;
          }
        }}
      >
        {pending ? t.guest.cancelling : t.guest.cancel}
      </Button>
    </div>
  );
}

export function GuestDeclined() {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <h2 className="text-2xl font-bold">{t.guest.declinedTitle}</h2>
      <p className="max-w-sm text-muted-foreground">{t.guest.declinedBody}</p>
      <Button
        variant="outline"
        loading={pending}
        onClick={async () => {
          setPending(true);
          await postJson('/api/auth/logout');
          router.push('/');
        }}
      >
        {t.player.backHome}
      </Button>
    </div>
  );
}
