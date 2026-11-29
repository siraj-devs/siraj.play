import { listPendingGuests } from '@/lib/game/guests';
import { resolveViewer } from '@/lib/game/state';
import { apiError, apiOk } from '@/lib/http';

/** Host-only: pending guest nicknames (never broadcast on the public channel). */
export async function GET(
  _request: Request,
  ctx: RouteContext<'/api/games/[gameId]/guests/pending'>,
) {
  const { gameId } = await ctx.params;
  const resolved = await resolveViewer(gameId);
  if (!resolved.ok) return apiError(resolved.error);
  if (resolved.viewer.role !== 'host') return apiError('forbidden');

  const result = await listPendingGuests(gameId);
  if (!result.ok) return apiError(result.error);
  return apiOk({ guests: result.guests });
}
