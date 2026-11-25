import ar, { type Dictionary } from './ar';
import type { Locale } from './config';
import en from './en';

export * from './config';
export type { Dictionary };

const dictionaries: Record<Locale, Dictionary> = { ar, en };

export const getDictionary = (locale: Locale): Dictionary =>
  dictionaries[locale];
