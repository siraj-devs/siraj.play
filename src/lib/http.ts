import 'server-only';

import env from '@/env';
import type { ApiError, ApiErrorCode } from '@/lib/game/types';
import { verifyPlayAppSignature } from '@/lib/signature';
import { PLAY_APP_HEADERS } from '@/types/game-snapshot';
import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';

const STATUS: Partial<Record<ApiErrorCode, number>> = {
  bad_request: 400,
  invalid_answer: 400,
  unauthenticated: 401,
  invalid_signature: 401,
  forbidden: 403,
  kicked: 403,
  declined: 403,
  not_found: 404,
  invalid_pin: 404,
  question_closed: 409,
  already_answered: 409,
  not_joinable: 409,
  too_early: 409,
  no_players: 409,
  game_full: 409,
  pending_full: 409,
  nickname_invalid: 400,
  nickname_taken: 409,
  idempotency_conflict: 422,
  rate_limited: 429,
  server_error: 500,
};

export function apiError(
  error: ApiErrorCode,
  extra: Omit<ApiError, 'error'> = {},
): NextResponse<ApiError> {
  return NextResponse.json(
    { error, ...extra },
    { status: STATUS[error] ?? 400, headers: { 'Cache-Control': 'no-store' } },
  );
}

export function apiOk<T>(body: T, status = 200): NextResponse<T> {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

const appOrigin = new URL(env.APP_URL).origin;

/**
 * CSRF protection for cookie-authenticated, state-changing routes: the request
 * must come from our own origin.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin) return origin === appOrigin;
  return request.headers.get('sec-fetch-site') === 'same-origin';
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  const first = forwarded?.split(',')[0]?.trim();
  return first || request.headers.get('x-real-ip') || 'unknown';
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function isCronAuthorized(request: Request): boolean {
  const header = request.headers.get('authorization') ?? '';
  return safeEqual(header, `Bearer ${env.CRON_SECRET}`);
}

/** Reads the raw body and verifies the base app's HMAC signature. */
export async function readSignedBody(
  request: Request,
): Promise<{ ok: true; rawBody: string } | { ok: false }> {
  const rawBody = await request.text();
  const valid = verifyPlayAppSignature({
    secret: env.PLAY_APP_SHARED_SECRET,
    timestamp: request.headers.get(PLAY_APP_HEADERS.timestamp),
    signature: request.headers.get(PLAY_APP_HEADERS.signature),
    rawBody,
  });
  return valid ? { ok: true, rawBody } : { ok: false };
}

/** Parses a JSON body (max 16 KB) without throwing. */
export async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > 16_384) return undefined;
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return undefined;
  }
}
