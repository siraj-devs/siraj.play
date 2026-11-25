import { createGame, hostUrlFor } from '@/lib/game/service';
import { apiError, apiOk, readSignedBody } from '@/lib/http';
import { parseGameSnapshot } from '@/lib/snapshot/schema';
import {
  PLAY_APP_HEADERS,
  type CreateGameResponse,
} from '@/types/game-snapshot';
import { createHash } from 'node:crypto';

/** Signed by the base app. See README "Contract with the base app". */
export async function POST(request: Request) {
  const signed = await readSignedBody(request);
  if (!signed.ok) return apiError('invalid_signature');

  const idempotencyKey = request.headers
    .get(PLAY_APP_HEADERS.idempotencyKey)
    ?.trim();
  if (!idempotencyKey || idempotencyKey.length > 200) {
    return apiError('bad_request', { message: 'missing Idempotency-Key' });
  }

  let body: unknown;
  try {
    body = JSON.parse(signed.rawBody);
  } catch {
    return apiError('bad_request', { message: 'invalid JSON' });
  }
  const parsed = parseGameSnapshot(body);
  if (!parsed.ok) return apiError('bad_request', { message: parsed.error });

  const result = await createGame({
    snapshot: parsed.snapshot,
    idempotencyKey,
    requestHash: createHash('sha256').update(signed.rawBody).digest('hex'),
  });
  if (!result.ok) {
    return apiError(result.error, {
      message: 'Idempotency-Key reused with a different body',
    });
  }

  const { game, created } = result;
  return apiOk<CreateGameResponse>(
    { gameId: game.id, pin: game.pin ?? '', hostUrl: await hostUrlFor(game) },
    created ? 201 : 200,
  );
}
