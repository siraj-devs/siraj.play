import { describe, expect, it } from 'vitest';
import { normalizeNicknameKey } from './normalize';
import { nicknamesEqual, validateNickname } from './validate';

describe('validateNickname', () => {
  it('trims and collapses spaces', () => {
    expect(validateNickname('  Abu   Lahya  ')).toEqual({
      ok: true,
      nickname: 'Abu Lahya',
    });
  });

  it('rejects empty, short, long, and no letter/digit', () => {
    expect(validateNickname('')).toMatchObject({ ok: false, issue: 'empty' });
    expect(validateNickname('أ')).toMatchObject({
      ok: false,
      issue: 'too_short',
    });
    expect(validateNickname('a'.repeat(21))).toMatchObject({
      ok: false,
      issue: 'too_long',
    });
    expect(validateNickname('--')).toMatchObject({
      ok: false,
      issue: 'no_alnum',
    });
  });

  it('accepts Arabic and Latin with digits', () => {
    expect(validateNickname('ضيف1')).toMatchObject({ ok: true });
    expect(validateNickname('Guest42')).toMatchObject({ ok: true });
  });

  it('rejects control and zero-width characters', () => {
    expect(validateNickname('ab\u200Bc')).toMatchObject({
      ok: false,
      issue: 'control',
    });
    expect(validateNickname('ab\nc')).toMatchObject({
      ok: false,
      issue: 'control',
    });
  });

  it('rejects basic English and Arabic profanity', () => {
    expect(validateNickname('fuck')).toMatchObject({
      ok: false,
      issue: 'profanity',
    });
    expect(validateNickname('شرموطة')).toMatchObject({
      ok: false,
      issue: 'profanity',
    });
  });
});

describe('nickname uniqueness key', () => {
  it('is case-insensitive and normalizes Arabic variants', () => {
    expect(nicknamesEqual('Guest', 'guest')).toBe(true);
    expect(normalizeNicknameKey('أحمد')).toBe(normalizeNicknameKey('احمد'));
    expect(nicknamesEqual('مَرْحَبًا', 'مرحبا')).toBe(true);
  });
});
