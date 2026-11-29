import {
  clearPlayerSession,
  getPlayerSession,
  setPlayerSession,
} from '@/lib/auth/session';
import { joinAsGuest } from '@/lib/game/guests';
import { apiError, apiOk, clientIp, isSameOrigin, readJson } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { z } from 'zod';

const bodySchema = z.object({
  pin: z.string().trim(),
  nickname: z.string().max(100),
});

/** Create a pending guest for a PIN; sets a game-scoped session cookie. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return apiError('forbidden');

  if (
    !(await rateLimit(`guest-join:ip:${clientIp(request)}`, {
      limit: 20,
      windowSec: 600,
    }))
  ) {
    return apiError('rate_limited');
  }

  const body = bodySchema.safeParse(await readJson(request));
  if (!body.success || !/^\d{6}$/.test(body.data.pin))
    return apiError('invalid_pin');

  const existing = await getPlayerSession();
  const result = await joinAsGuest(body.data.pin, body.data.nickname, existing);
  if (!result.ok) return apiError(result.error);

  // Replace any prior session with the guest cookie for this game.
  if (existing && existing.provider !== 'guest') {
    await clearPlayerSession();
  }
  await setPlayerSession(result.session);
  return apiOk({ gameId: result.gameId, playerId: result.playerId });
}
