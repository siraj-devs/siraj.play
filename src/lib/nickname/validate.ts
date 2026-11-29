import { normalizeNicknameKey } from './normalize';
import { PROFANITY_WORDS } from './profanity';

export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 20;

const CONTROL_OR_ZERO_WIDTH =
  /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/u;

/** At least one Arabic letter, Latin letter, or digit. */
const HAS_LETTER_OR_DIGIT = /[\p{Script=Arabic}\p{Script=Latin}\p{Number}]/u;

export type NicknameIssue =
  'empty' | 'too_short' | 'too_long' | 'no_alnum' | 'control' | 'profanity';

export type NicknameResult =
  { ok: true; nickname: string } | { ok: false; issue: NicknameIssue };

/** Trim, collapse repeated spaces, then validate length / content / profanity. */
export function validateNickname(raw: string): NicknameResult {
  // Reject control / zero-width on the raw input before whitespace collapse
  // would turn newlines into ordinary spaces.
  if (CONTROL_OR_ZERO_WIDTH.test(raw)) return { ok: false, issue: 'control' };
  const nickname = raw.trim().replace(/ +/g, ' ');
  if (!nickname) return { ok: false, issue: 'empty' };
  if (nickname.length < NICKNAME_MIN) return { ok: false, issue: 'too_short' };
  if (nickname.length > NICKNAME_MAX) return { ok: false, issue: 'too_long' };
  if (!HAS_LETTER_OR_DIGIT.test(nickname))
    return { ok: false, issue: 'no_alnum' };
  if (containsProfanity(nickname)) return { ok: false, issue: 'profanity' };
  return { ok: true, nickname };
}

function containsProfanity(nickname: string): boolean {
  const key = normalizeNicknameKey(nickname);
  const compact = key.replace(/\s+/g, '');
  for (const word of PROFANITY_WORDS) {
    const needle = normalizeNicknameKey(word);
    if (!needle) continue;
    if (key === needle || compact === needle.replace(/\s+/g, '')) return true;
    if (key.includes(needle) || compact.includes(needle.replace(/\s+/g, '')))
      return true;
  }
  return false;
}

/** Case-insensitive / Arabic-normalized equality for uniqueness checks. */
export function nicknamesEqual(a: string, b: string): boolean {
  return normalizeNicknameKey(a) === normalizeNicknameKey(b);
}
