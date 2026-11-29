import type { PlayerProvider } from '@/db/schema';
import { jwtVerify, SignJWT, type JWTPayload } from 'jose';
import { z } from 'zod';

/**
 * Signed tokens (HS256, SESSION_SECRET). Each kind has its own audience so a
 * token of one kind can never be replayed as another.
 */
const ISSUER = 'siraj-play';

export const TOKEN_TTL = {
  /** Player session cookie. */
  session: 7 * 24 * 60 * 60,
  /** Token inside `hostUrl`, exchanged for a host cookie. */
  hostLink: 2 * 60,
  /** Host cookie. */
  hostSession: 12 * 60 * 60,
  /** OAuth state + PKCE verifier cookie. */
  oauthState: 10 * 60,
} as const;

type Audience = 'session' | 'host-link' | 'host-session' | 'oauth-state';

const key = (secret: string) => new TextEncoder().encode(secret);

async function sign(
  secret: string,
  audience: Audience,
  payload: JWTPayload,
  ttlSec: number,
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(`${ttlSec}s`)
    .sign(key(secret));
}

async function verify<T>(
  secret: string,
  audience: Audience,
  token: string | undefined | null,
  schema: z.ZodType<T>,
): Promise<T | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(secret), {
      issuer: ISSUER,
      audience,
      algorithms: ['HS256'],
    });
    const parsed = schema.safeParse(payload);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// Player session ---------------------------------------------------------

const oauthProviderSchema = z.enum(['42', 'discord']);

const playerSessionSchema = z.discriminatedUnion('provider', [
  z.object({
    provider: oauthProviderSchema,
    providerUserId: z.string().min(1).max(100),
    displayName: z.string().min(1).max(100),
    avatarUrl: z.url().max(2000).nullable(),
  }),
  z.object({
    provider: z.literal('guest'),
    providerUserId: z.uuid(),
    displayName: z.string().min(1).max(100),
    avatarUrl: z.null(),
    /** Guest sessions are valid for this game only. */
    gameId: z.uuid(),
  }),
]) satisfies z.ZodType<
  | {
      provider: Exclude<PlayerProvider, 'guest'>;
      providerUserId: string;
      displayName: string;
      avatarUrl: string | null;
    }
  | {
      provider: 'guest';
      providerUserId: string;
      displayName: string;
      avatarUrl: null;
      gameId: string;
    }
>;
export type PlayerSession = z.infer<typeof playerSessionSchema>;

export const signPlayerSession = (secret: string, session: PlayerSession) =>
  sign(secret, 'session', session, TOKEN_TTL.session);

export const verifyPlayerSession = (
  secret: string,
  token: string | undefined,
) => verify(secret, 'session', token, playerSessionSchema);

// Host ---------------------------------------------------------------------

const hostClaimsSchema = z.object({
  gameId: z.uuid(),
  hostId: z.string().min(1),
  role: z.literal('host'),
});
export type HostClaims = z.infer<typeof hostClaimsSchema>;

export const signHostLinkToken = (
  secret: string,
  claims: Omit<HostClaims, 'role'>,
) => sign(secret, 'host-link', { ...claims, role: 'host' }, TOKEN_TTL.hostLink);

export const verifyHostLinkToken = (secret: string, token: string | null) =>
  verify(secret, 'host-link', token, hostClaimsSchema);

export const signHostSession = (secret: string, claims: HostClaims) =>
  sign(secret, 'host-session', claims, TOKEN_TTL.hostSession);

export const verifyHostSession = (secret: string, token: string | undefined) =>
  verify(secret, 'host-session', token, hostClaimsSchema);

// OAuth state ----------------------------------------------------------------

const oauthStateSchema = z.object({
  provider: oauthProviderSchema,
  state: z.string().min(16),
  codeVerifier: z.string().min(43).nullable(),
  next: z.string(),
});
export type OAuthState = z.infer<typeof oauthStateSchema>;

export const signOAuthState = (secret: string, state: OAuthState) =>
  sign(secret, 'oauth-state', state, TOKEN_TTL.oauthState);

export const verifyOAuthState = (secret: string, token: string | undefined) =>
  verify(secret, 'oauth-state', token, oauthStateSchema);
