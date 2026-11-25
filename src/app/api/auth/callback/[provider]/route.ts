import env from '@/env';
import { completeAuthorization, isProvider } from '@/lib/auth/oauth';
import { COOKIE, cookieOptions } from '@/lib/auth/session';
import {
  signPlayerSession,
  TOKEN_TTL,
  verifyOAuthState,
} from '@/lib/auth/tokens';
import { NextResponse, type NextRequest } from 'next/server';
import { timingSafeEqual } from 'node:crypto';

const loginError = (code: string) => {
  const response = NextResponse.redirect(
    new URL(`/login?error=${code}`, env.APP_URL),
  );
  response.cookies.delete(COOKIE.oauth);
  return response;
};

function sameState(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function GET(
  request: NextRequest,
  ctx: RouteContext<'/api/auth/callback/[provider]'>,
) {
  const { provider } = await ctx.params;
  if (!isProvider(provider)) return loginError('provider');

  const params = request.nextUrl.searchParams;
  if (params.get('error')) return loginError('denied');

  const stored = await verifyOAuthState(
    env.SESSION_SECRET,
    request.cookies.get(COOKIE.oauth)?.value,
  );
  const state = params.get('state');
  const code = params.get('code');
  if (
    !stored ||
    stored.provider !== provider ||
    !state ||
    !code ||
    !sameState(state, stored.state)
  ) {
    return loginError('state');
  }

  const profile = await completeAuthorization(
    provider,
    code,
    stored.codeVerifier,
  );
  if (!profile) return loginError('provider');

  const response = NextResponse.redirect(new URL(stored.next, env.APP_URL));
  response.cookies.delete(COOKIE.oauth);
  response.cookies.set(
    COOKIE.session,
    await signPlayerSession(env.SESSION_SECRET, profile),
    cookieOptions(TOKEN_TTL.session),
  );
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
