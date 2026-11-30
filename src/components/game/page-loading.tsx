'use client';

import { Spinner } from '@/components/ui/spinner';

export function PageLoading() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Spinner label="جارٍ التحميل…" />
    </div>
  );
}
