import { describe, expect, it } from 'vitest';
import {
  signHostLinkToken,
  signHostSession,
  signPlayerSession,
  verifyHostLinkToken,
  verifyHostSession,
  verifyPlayerSession,
} from './tokens';

const secret = 's'.repeat(32);
const gameId = '6f1c1d3e-8f7a-4b8e-9a51-1f0c2b3d4e5f';

describe('tokens', () => {
  it('round-trips a player session', async () => {
    const session = {
      provider: '42' as const,
      providerUserId: '123',
      displayName: 'lahya',
      avatarUrl: null,
    };
    const token = await signPlayerSession(secret, session);
    expect(await verifyPlayerSession(secret, token)).toEqual(session);
  });

  it('round-trips a guest session scoped to a game', async () => {
    const session = {
      provider: 'guest' as const,
      providerUserId: gameId,
      displayName: 'ضيف',
      avatarUrl: null,
      gameId,
    };
    const token = await signPlayerSession(secret, session);
    expect(await verifyPlayerSession(secret, token)).toEqual(session);
  });

  it('rejects a token signed with another secret', async () => {
    const token = await signHostLinkToken('o'.repeat(32), {
      gameId,
      hostId: 'h',
    });
    expect(await verifyHostLinkToken(secret, token)).toBeNull();
  });

  it('never accepts a host link token as a host session (or vice versa)', async () => {
    const link = await signHostLinkToken(secret, { gameId, hostId: 'h' });
    const session = await signHostSession(secret, {
      gameId,
      hostId: 'h',
      role: 'host',
    });
    expect(await verifyHostLinkToken(secret, link)).toEqual({
      gameId,
      hostId: 'h',
      role: 'host',
    });
    expect(await verifyHostSession(secret, link)).toBeNull();
    expect(await verifyHostLinkToken(secret, session)).toBeNull();
    expect(await verifyPlayerSession(secret, session)).toBeNull();
  });

  it('rejects garbage and empty tokens', async () => {
    expect(await verifyHostSession(secret, 'not.a.jwt')).toBeNull();
    expect(await verifyHostSession(secret, undefined)).toBeNull();
  });
});
