import { GAME_STATUSES } from '@/db/schema';
import { hostAction, type HostActionInput } from '@/lib/game/service';
import { resolveViewer } from '@/lib/game/state';
import { apiError, apiOk, isSameOrigin, readJson } from '@/lib/http';
import { deliverPendingResults } from '@/lib/results/outbox';
import { after } from 'next/server';
import { z } from 'zod';

const expected = z
  .object({
    status: z.enum(GAME_STATUSES),
    questionIndex: z.number().int().min(0).nullable(),
  })
  .optional();

const inputSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), expected }),
  z.object({
    action: z.literal('close'),
    expected,
    force: z.boolean().optional(),
  }),
  z.object({ action: z.literal('next'), expected }),
  z.object({ action: z.literal('end') }),
  z.object({ action: z.literal('kick'), playerId: z.uuid() }),
  z.object({ action: z.literal('approve_guest'), playerId: z.uuid() }),
  z.object({ action: z.literal('decline_guest'), playerId: z.uuid() }),
  z.object({ action: z.literal('approve_all_guests') }),
]) satisfies z.ZodType<HostActionInput>;

/** Host controls: start, close, next, end, kick, guest approval. */
export async function POST(
  request: Request,
  ctx: RouteContext<'/api/games/[gameId]/host/[action]'>,
) {
  if (!isSameOrigin(request)) return apiError('forbidden');
  const { gameId, action } = await ctx.params;

  const resolved = await resolveViewer(gameId);
  if (!resolved.ok) return apiError(resolved.error);
  if (resolved.viewer.role !== 'host') return apiError('forbidden');

  const body = await readJson(request);
  const input = inputSchema.safeParse({
    ...(typeof body === 'object' && body !== null ? body : {}),
    action,
  });
  if (!input.success) return apiError('bad_request');

  const result = await hostAction(gameId, input.data);
  if (!result.ok)
    return apiError(result.error, { retryInMs: result.retryInMs });

  if (result.finished) {
    after(() => deliverPendingResults({ gameId }).catch(console.error));
  }
  return apiOk({ changed: result.changed });
}
