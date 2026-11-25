import { db } from '@/db';
import env from '@/env';
import { hostSessionCookie } from '@/lib/auth/session';
import { verifyHostLinkToken } from '@/lib/auth/tokens';
import { getGame } from '@/lib/game/queries';
import { isUuid } from '@/lib/game/state';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * `hostUrl` lands here (the proxy rewrites `/host/{id}?token=…`). Exchanges
 * the short-lived token for a host cookie and redirects to the host page with
 * the token removed from the URL. Under a rewrite the request URL is still the
 * original one, so the game id must come from the route params.
 */
export async function GET(
  request: NextRequest,
  ctx: RouteContext<'/api/host/session/[gameId]'>,
) {
  const { gameId } = await ctx.params;
  const hostPage = new URL(
    isUuid(gameId) ? `/host/${gameId}` : '/',
    env.APP_URL,
  );

  const claims = await verifyHostLinkToken(
    env.SESSION_SECRET,
    request.nextUrl.searchParams.get('token'),
  );
  const game =
    claims && claims.gameId === gameId ? await getGame(db, gameId) : null;

  const response = NextResponse.redirect(hostPage, 303);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  if (
    claims &&
    game &&
    game.hostId === claims.hostId &&
    game.status !== 'finished'
  ) {
    const cookie = await hostSessionCookie(claims);
    response.cookies.set(cookie.name, cookie.value, cookie.options);
  }
  return response;
}
