import { describe, expect, it } from 'vitest';
import { safeNextPath } from './next-path';

describe('safeNextPath', () => {
  it('keeps same-site paths', () => {
    expect(safeNextPath('/play/abc')).toBe('/play/abc');
    expect(safeNextPath('/?pin=123456')).toBe('/?pin=123456');
  });

  it('rejects open redirects', () => {
    for (const value of [
      null,
      '',
      'https://evil.test',
      '//evil.test',
      '/\\evil.test',
      'javascript:alert(1)',
      '/ok\n',
    ]) {
      expect(safeNextPath(value)).toBe('/');
    }
  });
});
