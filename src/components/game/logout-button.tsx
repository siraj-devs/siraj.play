'use client';

import { Button } from '@/components/ui/button';
import { postJson } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n/client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function LogoutButton() {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      loading={pending}
      onClick={async () => {
        setPending(true);
        await postJson('/api/auth/logout');
        router.refresh();
        setPending(false);
      }}
    >
      {t.common.logout}
    </Button>
  );
}
