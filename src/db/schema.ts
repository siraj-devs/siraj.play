import type { GameSnapshot } from '@/types/game-snapshot';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/** Everything this app stores lives here. It never touches `public`. */
export const gameSchema = pgSchema('game');

export const GAME_STATUSES = [
  'lobby',
  'question',
  'reveal',
  'leaderboard',
  'finished',
] as const;
export type GameStatus = (typeof GAME_STATUSES)[number];

/**
 * Login providers. Stored as text without a DB check so a new provider only
 * needs an app change.
 */
export type PlayerProvider = '42' | 'discord' | 'guest';

export const PLAYER_STATUSES = [
  'pending',
  'approved',
  'declined',
  'kicked',
] as const;
export type PlayerStatus = (typeof PLAYER_STATUSES)[number];

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

export const games = gameSchema
  .table(
    'games',
    {
      id: uuid('id').primaryKey().defaultRandom(),
      pin: text('pin'),
      status: text('status').$type<GameStatus>().notNull().default('lobby'),
      snapshot: jsonb('snapshot').$type<GameSnapshot>().notNull(),
      /** Question ids in play order (shuffled once at creation if enabled). */
      questionOrder: jsonb('question_order').$type<string[]>().notNull(),
      /** sha256 of the create request body, to detect a reused key. */
      requestHash: text('request_hash').notNull(),
      sourceSessionId: text('source_session_id').notNull(),
      hostId: text('host_id').notNull(),
      hostDisplayName: text('host_display_name').notNull(),
      idempotencyKey: text('idempotency_key').notNull(),
      currentQuestionIndex: integer('current_question_index'),
      questionStartedAt: timestamptz('question_started_at'),
      questionDeadlineAt: timestamptz('question_deadline_at'),
      createdAt: timestamptz('created_at').notNull().defaultNow(),
      startedAt: timestamptz('started_at'),
      finishedAt: timestamptz('finished_at'),
    },
    (table) => [
      uniqueIndex('games_idempotency_key_key').on(table.idempotencyKey),
      uniqueIndex('games_active_pin_key')
        .on(table.pin)
        .where(sql`${table.pin} is not null and ${table.status} <> 'finished'`),
      index('games_finished_at_idx').on(table.finishedAt),
      check(
        'games_status_check',
        sql`${table.status} in ('lobby', 'question', 'reveal', 'leaderboard', 'finished')`,
      ),
      check('games_pin_format', sql`${table.pin} ~ '^[0-9]{6}$'`),
    ],
  )
  .enableRLS();

export const players = gameSchema
  .table(
    'players',
    {
      id: uuid('id').primaryKey().defaultRandom(),
      gameId: uuid('game_id')
        .notNull()
        .references(() => games.id, { onDelete: 'cascade' }),
      provider: text('provider').$type<PlayerProvider>().notNull(),
      providerUserId: text('provider_user_id').notNull(),
      displayName: text('display_name').notNull(),
      avatarUrl: text('avatar_url'),
      /** pending | approved | declined | kicked. Only approved play. */
      status: text('status')
        .$type<PlayerStatus>()
        .notNull()
        .default('approved'),
      requestedAt: timestamptz('requested_at').notNull().defaultNow(),
      decidedAt: timestamptz('decided_at'),
      joinedAt: timestamptz('joined_at').notNull().defaultNow(),
      /** Kept in sync when status becomes kicked (legacy soft-remove). */
      kickedAt: timestamptz('kicked_at'),
    },
    (table) => [
      uniqueIndex('players_game_provider_user_key').on(
        table.gameId,
        table.provider,
        table.providerUserId,
      ),
      index('players_game_id_idx').on(table.gameId),
      index('players_game_status_idx').on(table.gameId, table.status),
      check(
        'players_status_check',
        sql`${table.status} in ('pending', 'approved', 'declined', 'kicked')`,
      ),
    ],
  )
  .enableRLS();

export const answers = gameSchema
  .table(
    'answers',
    {
      id: uuid('id').primaryKey().defaultRandom(),
      gameId: uuid('game_id')
        .notNull()
        .references(() => games.id, { onDelete: 'cascade' }),
      playerId: uuid('player_id')
        .notNull()
        .references(() => players.id, { onDelete: 'cascade' }),
      questionId: text('question_id').notNull(),
      payload: jsonb('payload').$type<unknown>().notNull(),
      accuracy: numeric('accuracy', {
        precision: 5,
        scale: 4,
        mode: 'number',
      }).notNull(),
      points: integer('points').notNull(),
      answerTimeMs: integer('answer_time_ms').notNull(),
      submittedAt: timestamptz('submitted_at').notNull().defaultNow(),
    },
    (table) => [
      uniqueIndex('answers_game_question_player_key').on(
        table.gameId,
        table.questionId,
        table.playerId,
      ),
      index('answers_game_question_idx').on(table.gameId, table.questionId),
      index('answers_player_id_idx').on(table.playerId),
    ],
  )
  .enableRLS();

export const resultsOutbox = gameSchema
  .table(
    'results_outbox',
    {
      id: uuid('id').primaryKey().defaultRandom(),
      gameId: uuid('game_id')
        .notNull()
        .references(() => games.id, { onDelete: 'cascade' }),
      payload: jsonb('payload').$type<unknown>().notNull(),
      attempts: integer('attempts').notNull().default(0),
      nextAttemptAt: timestamptz('next_attempt_at').notNull().defaultNow(),
      deliveredAt: timestamptz('delivered_at'),
      lastError: text('last_error'),
      createdAt: timestamptz('created_at').notNull().defaultNow(),
    },
    (table) => [
      uniqueIndex('results_outbox_game_id_key').on(table.gameId),
      index('results_outbox_pending_idx')
        .on(table.nextAttemptAt)
        .where(sql`${table.deliveredAt} is null`),
    ],
  )
  .enableRLS();

export const rateLimits = gameSchema
  .table('rate_limits', {
    key: text('key').primaryKey(),
    windowStart: timestamptz('window_start').notNull(),
    count: integer('count').notNull(),
  })
  .enableRLS();

export type GameRow = typeof games.$inferSelect;
export type PlayerRow = typeof players.$inferSelect;
export type AnswerRow = typeof answers.$inferSelect;
