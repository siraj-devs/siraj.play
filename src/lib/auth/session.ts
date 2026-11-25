import 'server-only';

import env from '@/env';
import { cookies } from 'next/headers';
import {
  signHostSession,
  signPlayerSession,
  TOKEN_TTL,
  verifyHostSession,
  verifyPlayerSession,
  type HostClaims,
  type PlayerSession,
} from './tokens';

export const COOKIE = {
  session: 'play_session',
  oauth: 'play_oauth',
  host: (gameId: string) => `play_host_${gameId}`,
} as const;

export const secureCookies = env.APP_URL.startsWith('https://');

export const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: secureCookies,
  sameSite: 'lax' as const,
  path: '/',
  maxAge,
});

export async function getPlayerSession(): Promise<PlayerSession | null> {
  const store = await cookies();
  return verifyPlayerSession(
    env.SESSION_SECRET,
    store.get(COOKIE.session)?.value,
  );
}

export async function setPlayerSession(session: PlayerSession): Promise<void> {
  const store = await cookies();
  store.set(
    COOKIE.session,
    await signPlayerSession(env.SESSION_SECRET, session),
    cookieOptions(TOKEN_TTL.session),
  );
}

export async function clearPlayerSession(): Promise<void> {
  (await cookies()).delete(COOKIE.session);
}

/** Host claims for this game, or null. */
export async function getHostSession(
  gameId: string,
): Promise<HostClaims | null> {
  const store = await cookies();
  const claims = await verifyHostSession(
    env.SESSION_SECRET,
    store.get(COOKIE.host(gameId))?.value,
  );
  return claims?.gameId === gameId ? claims : null;
}

export async function hostSessionCookie(claims: HostClaims) {
  return {
    name: COOKIE.host(claims.gameId),
    value: await signHostSession(env.SESSION_SECRET, claims),
    options: cookieOptions(TOKEN_TTL.hostSession),
  };
}
