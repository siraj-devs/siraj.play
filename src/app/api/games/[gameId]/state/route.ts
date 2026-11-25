import { buildStateView, resolveViewer } from '@/lib/game/state';
import { apiError, apiOk } from '@/lib/http';

/** Role-aware game state, used by clients to resync. */
export async function GET(
  _request: Request,
  ctx: RouteContext<'/api/games/[gameId]/state'>,
) {
  const { gameId } = await ctx.params;
  const resolved = await resolveViewer(gameId);
  if (!resolved.ok) return apiError(resolved.error);
  return apiOk(await buildStateView(resolved.game, resolved.viewer));
}
