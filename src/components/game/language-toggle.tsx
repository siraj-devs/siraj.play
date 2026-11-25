'use client';

import { Button } from '@/components/ui/button';
import { postJson } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n/client';
import { useState } from 'react';

export function LanguageToggle({ className }: { className?: string }) {
  const { locale, t } = useI18n();
  const [pending, setPending] = useState(false);

  return (
    <Button
      variant="ghost"
      size="sm"
      className={className}
      loading={pending}
      aria-label={t.common.languageLabel}
      lang={locale === 'ar' ? 'en' : 'ar'}
      onClick={async () => {
        setPending(true);
        const result = await postJson('/api/locale', {
          locale: locale === 'ar' ? 'en' : 'ar',
        });
        if (result.ok) window.location.reload();
        else setPending(false);
      }}
    >
      {t.common.language}
    </Button>
  );
}
