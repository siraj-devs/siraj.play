import 'server-only';

import env from '@/env';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { PlayerSession } from './tokens';

/** OAuth login providers (guests are not OAuth). */
export type OAuthProvider = '42' | 'discord';

type Provider = {
  authorizeUrl: string;
  tokenUrl: string;
  scope: string;
  clientId: string;
  clientSecret: string;
  /** Send a PKCE S256 challenge (only where the provider supports it). */
  pkce: boolean;
  headers?: Record<string, string>;
  fetchProfile: (accessToken: string) => Promise<PlayerSession | null>;
};

// A browser-like UA from a datacenter IP triggers Cloudflare's JS challenge on
// the 42 API, so identify the app instead (same as the base app).
const FT_HEADERS = { 'User-Agent': `siraj-play/1.0 (+${env.APP_URL})` };

const ftProfileSchema = z.object({
  id: z.number(),
  login: z.string().min(1),
  image: z
    .object({
      link: z.string().nullish(),
      versions: z.object({ small: z.string().nullish() }).nullish(),
    })
    .nullish(),
});

const discordProfileSchema = z.object({
  id: z.string().regex(/^\d+$/),
  username: z.string().min(1),
  global_name: z.string().nullish(),
  avatar: z.string().nullish(),
});

const httpsUrl = (value: string | null | undefined) =>
  value && /^https:\/\//.test(value) ? value : null;

const PROVIDERS: Record<OAuthProvider, Provider> = {
  '42': {
    authorizeUrl: 'https://api.intra.42.fr/oauth/authorize',
    tokenUrl: 'https://api.intra.42.fr/oauth/token',
    scope: 'public',
    clientId: env.OAUTH_42_CLIENT_ID,
    clientSecret: env.OAUTH_42_CLIENT_SECRET,
    pkce: false,
    headers: FT_HEADERS,
    async fetchProfile(accessToken) {
      const response = await fetch('https://api.intra.42.fr/v2/me', {
        headers: { ...FT_HEADERS, Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      });
      if (!response.ok) return null;
      const parsed = ftProfileSchema.safeParse(await response.json());
      if (!parsed.success) return null;
      const { id, login, image } = parsed.data;
      return {
        provider: '42',
        providerUserId: String(id),
        displayName: login.slice(0, 100),
        avatarUrl: httpsUrl(image?.versions?.small ?? image?.link),
      };
    },
  },
  discord: {
    authorizeUrl: 'https://discord.com/oauth2/authorize',
    tokenUrl: 'https://discord.com/api/oauth2/token',
    scope: 'identify',
    clientId: env.OAUTH_DISCORD_CLIENT_ID,
    clientSecret: env.OAUTH_DISCORD_CLIENT_SECRET,
    pkce: true,
    async fetchProfile(accessToken) {
      const response = await fetch('https://discord.com/api/users/@me', {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      });
      if (!response.ok) return null;
      const parsed = discordProfileSchema.safeParse(await response.json());
      if (!parsed.success) return null;
      const { id, username, global_name, avatar } = parsed.data;
      const avatarUrl = avatar
        ? `https://cdn.discordapp.com/avatars/${id}/${avatar}.png?size=128`
        : `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(id) % BigInt(6))}.png`;
      return {
        provider: 'discord',
        providerUserId: id,
        displayName: (global_name || username).slice(0, 100),
        avatarUrl,
      };
    },
  },
};

export const PROVIDER_IDS = Object.keys(PROVIDERS) as OAuthProvider[];

export function isProvider(value: string): value is OAuthProvider {
  return value in PROVIDERS;
}

export const redirectUri = (provider: OAuthProvider) =>
  `${env.APP_URL}/api/auth/callback/${provider}`;

const base64url = (buffer: Buffer) => buffer.toString('base64url');

export function createAuthorization(provider: OAuthProvider) {
  const config = PROVIDERS[provider];
  const state = base64url(randomBytes(24));
  const codeVerifier = config.pkce ? base64url(randomBytes(32)) : null;

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri(provider),
    response_type: 'code',
    scope: config.scope,
    state,
  });
  if (codeVerifier) {
    params.set(
      'code_challenge',
      base64url(createHash('sha256').update(codeVerifier).digest()),
    );
    params.set('code_challenge_method', 'S256');
  }
  if (provider === 'discord') params.set('prompt', 'none');

  return { url: `${config.authorizeUrl}?${params}`, state, codeVerifier };
}

const tokenSchema = z.object({ access_token: z.string().min(1) });

/** Exchanges the code and returns the player's profile, or null. */
export async function completeAuthorization(
  provider: OAuthProvider,
  code: string,
  codeVerifier: string | null,
): Promise<PlayerSession | null> {
  const config = PROVIDERS[provider];
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code,
    redirect_uri: redirectUri(provider),
  });
  if (codeVerifier) body.set('code_verifier', codeVerifier);

  const response = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: {
      ...config.headers,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body,
    cache: 'no-store',
  });
  if (!response.ok) {
    console.error(`[oauth:${provider}] token exchange failed`, response.status);
    return null;
  }
  const token = tokenSchema.safeParse(await response.json());
  if (!token.success) return null;

  const profile = await config.fetchProfile(token.data.access_token);
  if (!profile) console.error(`[oauth:${provider}] profile fetch failed`);
  return profile;
}
