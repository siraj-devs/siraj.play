'use client';

import { Spinner } from '@/components/ui/spinner';
import { useI18n } from '@/lib/i18n/client';

export function PageLoading() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Spinner label={t.common.loading} />
    </div>
  );
}
