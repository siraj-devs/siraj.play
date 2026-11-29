/** Strip Arabic diacritics and collapse common letter variants for matching. */
export function normalizeArabic(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');
}

/** Lowercase Latin + Arabic normalization for uniqueness / profanity checks. */
export function normalizeNicknameKey(nickname: string): string {
  return normalizeArabic(nickname).toLocaleLowerCase('en-US');
}
