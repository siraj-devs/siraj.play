import { getPlayerSession } from '@/lib/auth/session';
import { joinGame } from '@/lib/game/service';
import { apiError, apiOk, clientIp, isSameOrigin, readJson } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { z } from 'zod';

const bodySchema = z.object({ pin: z.string().trim() });

/** Join by PIN. Wrong, finished, or unknown PINs all get the same error. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return apiError('forbidden');

  const session = await getPlayerSession();
  if (!session) return apiError('unauthenticated');

  const [ipOk, userOk] = await Promise.all([
    rateLimit(`join:ip:${clientIp(request)}`, { limit: 30, windowSec: 600 }),
    rateLimit(`join:user:${session.provider}:${session.providerUserId}`, {
      limit: 10,
      windowSec: 60,
    }),
  ]);
  if (!ipOk || !userOk) return apiError('rate_limited');

  const body = bodySchema.safeParse(await readJson(request));
  if (!body.success || !/^\d{6}$/.test(body.data.pin))
    return apiError('invalid_pin');

  const result = await joinGame(body.data.pin, session);
  if (!result.ok) return apiError(result.error);
  return apiOk({ gameId: result.gameId });
}
