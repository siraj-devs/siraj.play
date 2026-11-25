import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  SIGNATURE_MAX_SKEW_MS,
  signPlayAppRequest,
  verifyPlayAppSignature,
} from './signature';

const secret = 'x'.repeat(32);
const body = '{"hello":"world"}';
const now = 1_764_000_000_000;
const timestamp = String(now);

describe('signature', () => {
  it('matches the base app formula hex(HMAC(secret, `${ts}.${body}`))', () => {
    const expected = createHmac('sha256', secret)
      .update(`${timestamp}.${body}`)
      .digest('hex');
    expect(signPlayAppRequest(secret, timestamp, body)).toBe(expected);
  });

  it('accepts a valid signature (case-insensitive hex)', () => {
    const signature = signPlayAppRequest(secret, timestamp, body);
    expect(
      verifyPlayAppSignature({
        secret,
        timestamp,
        rawBody: body,
        signature,
        now,
      }),
    ).toBe(true);
    expect(
      verifyPlayAppSignature({
        secret,
        timestamp,
        rawBody: body,
        signature: signature.toUpperCase(),
        now,
      }),
    ).toBe(true);
  });

  it('rejects a tampered body, wrong secret, or malformed signature', () => {
    const signature = signPlayAppRequest(secret, timestamp, body);
    const verify = (
      overrides: Partial<Parameters<typeof verifyPlayAppSignature>[0]>,
    ) =>
      verifyPlayAppSignature({
        secret,
        timestamp,
        rawBody: body,
        signature,
        now,
        ...overrides,
      });
    expect(verify({ rawBody: `${body} ` })).toBe(false);
    expect(verify({ secret: 'y'.repeat(32) })).toBe(false);
    expect(verify({ signature: 'abc' })).toBe(false);
    expect(verify({ signature: null })).toBe(false);
    expect(verify({ timestamp: null })).toBe(false);
    expect(verify({ timestamp: '12.5' })).toBe(false);
  });

  it('rejects timestamps outside the 5 minute window', () => {
    const at = (offset: number) => {
      const ts = String(now + offset);
      return verifyPlayAppSignature({
        secret,
        timestamp: ts,
        rawBody: body,
        signature: signPlayAppRequest(secret, ts, body),
        now,
      });
    };
    expect(at(SIGNATURE_MAX_SKEW_MS)).toBe(true);
    expect(at(-SIGNATURE_MAX_SKEW_MS)).toBe(true);
    expect(at(SIGNATURE_MAX_SKEW_MS + 1)).toBe(false);
    expect(at(-SIGNATURE_MAX_SKEW_MS - 1)).toBe(false);
  });
});
