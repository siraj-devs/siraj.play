import { db } from '@/db';
import { getGame } from '@/lib/game/queries';
import { hostUrlFor } from '@/lib/game/service';
import { isUuid } from '@/lib/game/state';
import { apiError, apiOk, readSignedBody } from '@/lib/http';

/** Signed by the base app: a fresh host link for an active game. */
export async function POST(
  request: Request,
  ctx: RouteContext<'/api/games/[gameId]/host-link'>,
) {
  const signed = await readSignedBody(request);
  if (!signed.ok) return apiError('invalid_signature');

  const { gameId } = await ctx.params;
  const game = isUuid(gameId) ? await getGame(db, gameId) : null;
  if (!game || game.status === 'finished') return apiError('not_found');

  return apiOk({ hostUrl: await hostUrlFor(game) });
}
