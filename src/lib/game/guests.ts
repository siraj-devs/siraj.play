import 'server-only';

import { db } from '@/db';
import { games, players, type PlayerRow } from '@/db/schema';
import type { PlayerSession } from '@/lib/auth/tokens';
import { nicknamesEqual, validateNickname } from '@/lib/nickname';
import { publish } from '@/lib/realtime/publish';
import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import {
  blocksGuestRerequest,
  holdsNickname,
  isPendingExpired,
  MAX_PENDING_GUESTS,
  MAX_PLAYERS_PER_GAME,
} from './player-status';
import {
  countActivePlayers,
  countPendingGuests,
  listPendingGuestRows,
  lockGame,
  toPendingGuest,
} from './queries';
import type { ApiErrorCode, PendingGuest, Result } from './types';

const fail = (error: ApiErrorCode) => ({ ok: false as const, error });

/**
 * Lazily mark expired pending requests as declined. Returns how many were
 * expired (for publishing an updated count).
 */
export async function expireStalePending(
  gameId: string,
): Promise<{ expired: number; pendingCount: number }> {
  const pending = await listPendingGuestRows(db, gameId);
  const now = Date.now();
  const staleIds = pending
    .filter((row) => isPendingExpired(row.requestedAt, now))
    .map((row) => row.id);
  if (staleIds.length === 0) {
    return { expired: 0, pendingCount: pending.length };
  }
  await db
    .update(players)
    .set({ status: 'declined', decidedAt: sql`now()` })
    .where(
      and(
        eq(players.gameId, gameId),
        eq(players.status, 'pending'),
        inArray(players.id, staleIds),
      ),
    );
  const pendingCount = await countPendingGuests(db, gameId);
  return { expired: staleIds.length, pendingCount };
}

export async function joinAsGuest(
  pin: string,
  rawNickname: string,
  session: PlayerSession | null,
): Promise<
  Result<{
    gameId: string;
    playerId: string;
    session: Extract<PlayerSession, { provider: 'guest' }>;
  }>
> {
  const validated = validateNickname(rawNickname);
  if (!validated.ok) return fail('nickname_invalid');

  const result = await db.transaction(async (tx) => {
    const [game] = await tx
      .select()
      .from(games)
      .where(and(eq(games.pin, pin), ne(games.status, 'finished')))
      .for('update')
      .limit(1);
    if (!game) return fail('invalid_pin');

    // One-session-one-request for this game: declined/kicked cannot try again.
    if (session?.provider === 'guest' && session.gameId === game.id) {
      const [existing] = await tx
        .select()
        .from(players)
        .where(
          and(
            eq(players.gameId, game.id),
            eq(players.provider, 'guest'),
            eq(players.providerUserId, session.providerUserId),
          ),
        )
        .limit(1);
      if (existing) {
        if (
          existing.status === 'pending' &&
          isPendingExpired(existing.requestedAt)
        ) {
          await tx
            .update(players)
            .set({ status: 'declined', decidedAt: sql`now()` })
            .where(
              and(eq(players.id, existing.id), eq(players.status, 'pending')),
            );
          return fail('declined');
        }
        if (blocksGuestRerequest(existing.status)) {
          return fail(existing.status === 'kicked' ? 'kicked' : 'declined');
        }
        if (existing.status === 'pending' || existing.status === 'approved') {
          return {
            ok: true as const,
            reused: true as const,
            gameId: existing.gameId,
            player: existing,
            pendingCount: await countPendingGuests(tx, game.id),
          };
        }
      }
    }

    // Expire stale pending inside the locked game.
    const pendingRows = await listPendingGuestRows(tx, game.id);
    const now = Date.now();
    const stale = pendingRows.filter((row) =>
      isPendingExpired(row.requestedAt, now),
    );
    for (const row of stale) {
      await tx
        .update(players)
        .set({ status: 'declined', decidedAt: sql`now()` })
        .where(
          and(
            eq(players.id, row.id),
            eq(players.gameId, game.id),
            eq(players.status, 'pending'),
          ),
        );
    }

    const pendingCount = await countPendingGuests(tx, game.id);
    if (pendingCount >= MAX_PENDING_GUESTS) return fail('pending_full');

    if ((await countActivePlayers(tx, game.id)) >= MAX_PLAYERS_PER_GAME) {
      return fail('game_full');
    }

    const holders = await tx
      .select({
        displayName: players.displayName,
        status: players.status,
      })
      .from(players)
      .where(eq(players.gameId, game.id));
    const taken = holders.some(
      (row) =>
        holdsNickname(row.status) &&
        nicknamesEqual(row.displayName, validated.nickname),
    );
    if (taken) return fail('nickname_taken');

    const providerUserId = randomUUID();
    const [row] = await tx
      .insert(players)
      .values({
        gameId: game.id,
        provider: 'guest',
        providerUserId,
        displayName: validated.nickname,
        avatarUrl: null,
        status: 'pending',
        requestedAt: sql`now()`,
        decidedAt: null,
      })
      .returning();

    return {
      ok: true as const,
      reused: false as const,
      gameId: game.id,
      player: row,
      pendingCount: pendingCount + 1,
    };
  });

  if (!result.ok) return result;

  if (!result.reused) {
    await publish(result.gameId, {
      type: 'join_request_count',
      count: result.pendingCount,
    });
  }

  return {
    ok: true,
    gameId: result.gameId,
    playerId: result.player.id,
    session: {
      provider: 'guest',
      providerUserId: result.player.providerUserId,
      displayName: result.player.displayName,
      avatarUrl: null,
      gameId: result.gameId,
    },
  };
}

export async function cancelGuestRequest(
  session: PlayerSession,
): Promise<Result<{ gameId: string }>> {
  if (session.provider !== 'guest') return fail('forbidden');

  const result = await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(players)
      .where(
        and(
          eq(players.gameId, session.gameId),
          eq(players.provider, 'guest'),
          eq(players.providerUserId, session.providerUserId),
        ),
      )
      .for('update')
      .limit(1);
    if (!row) return fail('not_found');
    if (row.status !== 'pending') return fail('not_joinable');

    await tx.delete(players).where(eq(players.id, row.id));
    const pendingCount = await countPendingGuests(tx, row.gameId);
    return { ok: true as const, gameId: row.gameId, pendingCount };
  });

  if (!result.ok) return result;
  await publish(result.gameId, {
    type: 'join_request_count',
    count: result.pendingCount,
  });
  return { ok: true, gameId: result.gameId };
}

export async function listPendingGuests(
  gameId: string,
): Promise<Result<{ guests: PendingGuest[] }>> {
  const { expired, pendingCount } = await expireStalePending(gameId);
  if (expired > 0) {
    await publish(gameId, { type: 'join_request_count', count: pendingCount });
  }
  const rows = await listPendingGuestRows(db, gameId);
  return {
    ok: true,
    guests: rows.map(toPendingGuest),
  };
}

async function decideGuest(
  gameId: string,
  playerId: string,
  decision: 'approved' | 'declined',
): Promise<Result<{ changed: boolean }>> {
  const result = await db.transaction(async (tx) => {
    const game = await lockGame(tx, gameId);
    if (!game) return fail('not_found');
    if (game.status === 'finished') return fail('not_joinable');

    const [row] = await tx
      .select()
      .from(players)
      .where(
        and(
          eq(players.id, playerId),
          eq(players.gameId, gameId),
          eq(players.provider, 'guest'),
        ),
      )
      .for('update')
      .limit(1);
    if (!row) return fail('not_found');

    // Lazy expiry: a stale pending is declined, then this approve is a no-op.
    if (row.status === 'pending' && isPendingExpired(row.requestedAt)) {
      await tx
        .update(players)
        .set({ status: 'declined', decidedAt: sql`now()` })
        .where(and(eq(players.id, row.id), eq(players.status, 'pending')));
      return {
        ok: true as const,
        changed: false,
        decision: 'declined' as const,
        player: null as PlayerRow | null,
        pendingCount: await countPendingGuests(tx, gameId),
        playerCount: await countActivePlayers(tx, gameId),
      };
    }

    if (row.status !== 'pending') {
      // Idempotent: already decided the same way, or otherwise settled.
      return {
        ok: true as const,
        changed: false,
        decision: row.status === 'approved' ? ('approved' as const) : decision,
        player: null as PlayerRow | null,
        pendingCount: await countPendingGuests(tx, gameId),
        playerCount: await countActivePlayers(tx, gameId),
      };
    }

    const [updated] = await tx
      .update(players)
      .set({
        status: decision,
        decidedAt: sql`now()`,
        ...(decision === 'approved' ? { joinedAt: sql`now()` } : {}),
      })
      .where(
        and(
          eq(players.id, playerId),
          eq(players.gameId, gameId),
          eq(players.status, 'pending'),
        ),
      )
      .returning();

    // Race with cancel: row vanished or was no longer pending.
    if (!updated) {
      return {
        ok: true as const,
        changed: false,
        decision,
        player: null as PlayerRow | null,
        pendingCount: await countPendingGuests(tx, gameId),
        playerCount: await countActivePlayers(tx, gameId),
      };
    }

    return {
      ok: true as const,
      changed: true,
      decision,
      player: updated,
      pendingCount: await countPendingGuests(tx, gameId),
      playerCount: await countActivePlayers(tx, gameId),
    };
  });

  if (!result.ok) return result;

  const events = [
    { type: 'join_request_count' as const, count: result.pendingCount },
    ...(result.changed
      ? [
          {
            type: 'join_decision' as const,
            playerId,
            decision: result.decision,
          },
        ]
      : []),
    ...(result.changed && result.decision === 'approved' && result.player
      ? [
          {
            type: 'player_joined' as const,
            player: {
              id: result.player.id,
              displayName: result.player.displayName,
              avatarUrl: result.player.avatarUrl,
              provider: result.player.provider,
            },
            playerCount: result.playerCount,
          },
        ]
      : []),
  ];
  if (events.length) await publish(gameId, ...events);
  return { ok: true, changed: result.changed };
}

export const approveGuest = (gameId: string, playerId: string) =>
  decideGuest(gameId, playerId, 'approved');

export const declineGuest = (gameId: string, playerId: string) =>
  decideGuest(gameId, playerId, 'declined');

export async function approveAllGuests(
  gameId: string,
): Promise<Result<{ changed: boolean; approved: number }>> {
  const listed = await listPendingGuests(gameId);
  if (!listed.ok) return listed;

  let approved = 0;
  for (const guest of listed.guests) {
    const result = await approveGuest(gameId, guest.id);
    if (result.ok && result.changed) approved += 1;
  }
  return { ok: true, changed: approved > 0, approved };
}
