import { describe, expect, it } from 'vitest';
import {
  encodeQr,
  formatBits,
  numDataCodewords,
  reedSolomonDivisor,
  reedSolomonRemainder,
} from '.';

describe('QR encoder', () => {
  it('matches the published data capacities (codewords)', () => {
    expect(numDataCodewords(1, 'L')).toBe(19);
    expect(numDataCodewords(1, 'M')).toBe(16);
    expect(numDataCodewords(1, 'H')).toBe(9);
    expect(numDataCodewords(2, 'M')).toBe(28);
    expect(numDataCodewords(3, 'M')).toBe(44);
    expect(numDataCodewords(4, 'M')).toBe(64);
    expect(numDataCodewords(5, 'M')).toBe(86);
    expect(numDataCodewords(6, 'M')).toBe(108);
    expect(numDataCodewords(7, 'M')).toBe(124);
    expect(numDataCodewords(10, 'M')).toBe(216);
    expect(numDataCodewords(40, 'L')).toBe(2956);
    expect(numDataCodewords(40, 'H')).toBe(1276);
  });

  it('computes Reed–Solomon ECC for the "HELLO WORLD" 1-M example', () => {
    const data = [
      32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17,
    ];
    expect(reedSolomonRemainder(data, reedSolomonDivisor(10))).toEqual([
      196, 35, 39, 119, 235, 215, 231, 226, 93, 23,
    ]);
  });

  it('computes BCH format bits', () => {
    expect(formatBits('M', 0)).toBe(0b101010000010010);
    expect(formatBits('L', 0)).toBe(0b111011111000100);
    expect(formatBits('H', 7)).toBe(0b000100000111011);
  });

  it('builds a matrix with finder patterns, timing, and the dark module', () => {
    const qr = encodeQr('https://play.example.com/?pin=123456');
    expect(qr.size).toBe(qr.version * 4 + 17);
    const m = qr.modules;
    for (const [x0, y0] of [
      [0, 0],
      [qr.size - 7, 0],
      [0, qr.size - 7],
    ]) {
      // finder: dark ring, light ring, dark 3x3 centre
      expect(m[y0][x0]).toBe(true);
      expect(m[y0 + 1][x0 + 1]).toBe(false);
      expect(m[y0 + 3][x0 + 3]).toBe(true);
      expect(m[y0 + 6][x0 + 6]).toBe(true);
    }
    for (let i = 8; i < qr.size - 8; i += 1) {
      expect(m[6][i]).toBe(i % 2 === 0);
      expect(m[i][6]).toBe(i % 2 === 0);
    }
    expect(m[qr.size - 8][8]).toBe(true);
  });

  it('picks larger versions for longer text', () => {
    expect(encodeQr('a').version).toBe(1);
    expect(encodeQr('x'.repeat(100)).version).toBeGreaterThan(4);
    expect(encodeQr('x'.repeat(300)).version).toBeGreaterThanOrEqual(10);
  });
});
