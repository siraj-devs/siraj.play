import { API_ERROR_CODES, type ApiErrorCode } from '@/lib/game/types';

export type ClientResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApiErrorCode | 'network'; retryInMs?: number };

function parseError(body: unknown): {
  error: ApiErrorCode;
  retryInMs?: number;
} {
  if (typeof body === 'object' && body !== null && 'error' in body) {
    const { error, retryInMs } = body as {
      error: unknown;
      retryInMs?: unknown;
    };
    if (
      typeof error === 'string' &&
      (API_ERROR_CODES as readonly string[]).includes(error)
    ) {
      return {
        error: error as ApiErrorCode,
        retryInMs: typeof retryInMs === 'number' ? retryInMs : undefined,
      };
    }
  }
  return { error: 'server_error' };
}

async function request<T>(
  url: string,
  init: RequestInit,
): Promise<ClientResult<T>> {
  let response: Response;
  try {
    response = await fetch(url, { cache: 'no-store', ...init });
  } catch {
    return { ok: false, error: 'network' };
  }
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return { ok: true, data: body as T };
  return { ok: false, ...parseError(body) };
}

export const getJson = <T>(url: string) => request<T>(url, { method: 'GET' });

export const postJson = <T>(url: string, body: unknown = {}) =>
  request<T>(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
