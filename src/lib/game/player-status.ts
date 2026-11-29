import type { PlayerStatus } from '@/db/schema';

/** Only approved players appear in lists, scoring, answers, and results. */
export function isActivePlayerStatus(status: PlayerStatus): boolean {
  return status === 'approved';
}

/** Nicknames held by anyone who is not declined (pending/approved/kicked). */
export function holdsNickname(status: PlayerStatus): boolean {
  return status !== 'declined';
}

export const MAX_PENDING_GUESTS = 20;
export const MAX_PLAYERS_PER_GAME = 300;
export const PENDING_REQUEST_TTL_MS = 10 * 60 * 1000;

export function isPendingExpired(
  requestedAt: Date | number,
  now = Date.now(),
): boolean {
  const at = requestedAt instanceof Date ? requestedAt.getTime() : requestedAt;
  return now - at >= PENDING_REQUEST_TTL_MS;
}

/**
 * Session that was declined or kicked cannot request again for this game.
 * Pending/approved may continue; cancelled sessions are deleted.
 */
export function blocksGuestRerequest(status: PlayerStatus): boolean {
  return status === 'declined' || status === 'kicked';
}

/** Pure filter used by tests and mirrored by SQL `status = 'approved'`. */
export function filterActivePlayers<T extends { status: PlayerStatus }>(
  rows: T[],
): T[] {
  return rows.filter((row) => isActivePlayerStatus(row.status));
}
