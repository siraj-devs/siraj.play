import { submitAnswer } from '@/lib/game/service';
import { resolveViewer } from '@/lib/game/state';
import { apiError, apiOk, isSameOrigin, readJson } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { z } from 'zod';

const bodySchema = z.object({
  questionId: z.string().min(1).max(200),
  payload: z.unknown(),
});

export async function POST(
  request: Request,
  ctx: RouteContext<'/api/games/[gameId]/answer'>,
) {
  if (!isSameOrigin(request)) return apiError('forbidden');
  const { gameId } = await ctx.params;

  const resolved = await resolveViewer(gameId);
  if (!resolved.ok) return apiError(resolved.error);
  if (resolved.viewer.role !== 'player') return apiError('forbidden');
  const { player } = resolved.viewer;

  if (!(await rateLimit(`answer:${player.id}`, { limit: 30, windowSec: 60 }))) {
    return apiError('rate_limited');
  }

  const body = bodySchema.safeParse(await readJson(request));
  if (!body.success) return apiError('bad_request');

  const result = await submitAnswer({
    gameId,
    player,
    questionId: body.data.questionId,
    payload: body.data.payload,
  });
  if (!result.ok) return apiError(result.error);
  return apiOk({ accepted: true });
}
