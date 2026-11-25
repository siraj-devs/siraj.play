import { apiError, apiOk, isSameOrigin, readJson } from '@/lib/http';
import { LOCALE_COOKIE, isLocale } from '@/lib/i18n/config';
import { cookies } from 'next/headers';
import { z } from 'zod';

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return apiError('forbidden');
  const body = z
    .object({ locale: z.string() })
    .safeParse(await readJson(request));
  if (!body.success || !isLocale(body.data.locale))
    return apiError('bad_request');

  (await cookies()).set(LOCALE_COOKIE, body.data.locale, {
    path: '/',
    sameSite: 'lax',
    maxAge: 365 * 24 * 60 * 60,
  });
  return apiOk({ locale: body.data.locale });
}
