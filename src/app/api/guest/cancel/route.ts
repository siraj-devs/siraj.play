import { clearPlayerSession, getPlayerSession } from '@/lib/auth/session';
import { cancelGuestRequest } from '@/lib/game/guests';
import { apiError, apiOk, isSameOrigin } from '@/lib/http';

/** Withdraw a pending guest request and clear the session cookie. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return apiError('forbidden');

  const session = await getPlayerSession();
  if (!session) return apiError('unauthenticated');
  if (session.provider !== 'guest') return apiError('forbidden');

  const result = await cancelGuestRequest(session);
  if (!result.ok) return apiError(result.error);

  await clearPlayerSession();
  return apiOk({ cancelled: true });
}
