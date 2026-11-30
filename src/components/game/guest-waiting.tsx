'use client';

import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { postJson } from '@/lib/api-client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function GuestWaiting({ displayName }: { displayName: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <Spinner className="size-10" />
      <h2 className="font-kufam text-2xl font-bold">بانتظار موافقة المضيف</h2>
      <p className="text-lg font-semibold">{displayName}</p>
      <p className="text-muted-foreground">
        سيظهر اسمك في اللعبة بعد الموافقة.
      </p>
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
        {pending ? 'جارٍ الإلغاء…' : 'إلغاء الطلب'}
      </Button>
    </div>
  );
}

export function GuestDeclined() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <h2 className="font-kufam text-2xl font-bold">لم تتم الموافقة</h2>
      <p className="max-w-sm text-muted-foreground">
        اعتذر المضيف عن قبول طلبك هذه المرة.
      </p>
      <Button
        variant="outline"
        loading={pending}
        onClick={async () => {
          setPending(true);
          await postJson('/api/auth/logout');
          router.push('/');
        }}
      >
        العودة للرئيسية
      </Button>
    </div>
  );
}
