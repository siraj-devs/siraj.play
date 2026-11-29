import { describe, expect, it } from 'vitest';
import {
  blocksGuestRerequest,
  filterActivePlayers,
  holdsNickname,
  isActivePlayerStatus,
  isPendingExpired,
  PENDING_REQUEST_TTL_MS,
} from './player-status';

describe('player status rules', () => {
  it('only approved players are active', () => {
    expect(isActivePlayerStatus('approved')).toBe(true);
    expect(isActivePlayerStatus('pending')).toBe(false);
    expect(isActivePlayerStatus('declined')).toBe(false);
    expect(isActivePlayerStatus('kicked')).toBe(false);
  });

  it('excludes pending/declined/kicked from scoring-style filters', () => {
    const rows = [
      { id: 'a', status: 'approved' as const, score: 10 },
      { id: 'b', status: 'pending' as const, score: 99 },
      { id: 'c', status: 'declined' as const, score: 5 },
      { id: 'd', status: 'kicked' as const, score: 7 },
    ];
    expect(filterActivePlayers(rows).map((r) => r.id)).toEqual(['a']);
  });

  it('nickname is held by everyone except declined', () => {
    expect(holdsNickname('pending')).toBe(true);
    expect(holdsNickname('approved')).toBe(true);
    expect(holdsNickname('kicked')).toBe(true);
    expect(holdsNickname('declined')).toBe(false);
  });

  it('declined and kicked sessions cannot re-request', () => {
    expect(blocksGuestRerequest('declined')).toBe(true);
    expect(blocksGuestRerequest('kicked')).toBe(true);
    expect(blocksGuestRerequest('pending')).toBe(false);
    expect(blocksGuestRerequest('approved')).toBe(false);
  });

  it('pending requests expire after 10 minutes', () => {
    const requestedAt = Date.now() - PENDING_REQUEST_TTL_MS;
    expect(isPendingExpired(requestedAt)).toBe(true);
    expect(isPendingExpired(Date.now() - PENDING_REQUEST_TTL_MS + 1000)).toBe(
      false,
    );
  });
});
