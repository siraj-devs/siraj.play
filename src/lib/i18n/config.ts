export const LOCALES = ['ar', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'ar';
export const LOCALE_COOKIE = 'play_locale';

export const isLocale = (value: string | undefined | null): value is Locale =>
  value === 'ar' || value === 'en';

export const dirOf = (locale: Locale) => (locale === 'ar' ? 'rtl' : 'ltr');
