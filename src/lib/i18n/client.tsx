'use client';

import { createContext, use, type ReactNode } from 'react';
import { getDictionary, type Dictionary, type Locale } from '.';
import { dirOf } from './config';

type I18n = { locale: Locale; dir: 'rtl' | 'ltr'; t: Dictionary };

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  return (
    <I18nContext
      value={{ locale, dir: dirOf(locale), t: getDictionary(locale) }}
    >
      {children}
    </I18nContext>
  );
}

export function useI18n(): I18n {
  const value = use(I18nContext);
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>');
  return value;
}
