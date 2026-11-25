import env from '@/env';
import { safeNextPath } from '@/lib/auth/next-path';
import { createAuthorization, isProvider } from '@/lib/auth/oauth';
import { COOKIE, cookieOptions } from '@/lib/auth/session';
import { signOAuthState, TOKEN_TTL } from '@/lib/auth/tokens';
import { NextResponse, type NextRequest } from 'next/server';

/** Starts the OAuth authorization code flow (state + PKCE where supported). */
export async function GET(
  request: NextRequest,
  ctx: RouteContext<'/api/auth/[provider]'>,
) {
  const { provider } = await ctx.params;
  if (!isProvider(provider)) {
    return NextResponse.redirect(new URL('/login?error=provider', env.APP_URL));
  }

  const next = safeNextPath(request.nextUrl.searchParams.get('next'));
  const { url, state, codeVerifier } = createAuthorization(provider);

  const response = NextResponse.redirect(url);
  response.cookies.set(
    COOKIE.oauth,
    await signOAuthState(env.SESSION_SECRET, {
      provider,
      state,
      codeVerifier,
      next,
    }),
    cookieOptions(TOKEN_TTL.oauthState),
  );
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
