-- Play app bootstrap. Touches only the `game` schema and the `game_app` role.
-- Safe to re-run: every statement is idempotent.
-- The game_app password is NOT set here; set it manually (see README).

CREATE SCHEMA IF NOT EXISTS "game";
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'game_app') THEN
    CREATE ROLE game_app LOGIN NOINHERIT NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "game"."games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pin" text,
	"status" text DEFAULT 'lobby' NOT NULL,
	"snapshot" jsonb NOT NULL,
	"question_order" jsonb NOT NULL,
	"request_hash" text NOT NULL,
	"source_session_id" text NOT NULL,
	"host_id" text NOT NULL,
	"host_display_name" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"current_question_index" integer,
	"question_started_at" timestamp with time zone,
	"question_deadline_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	CONSTRAINT "games_status_check" CHECK ("status" in ('lobby', 'question', 'reveal', 'leaderboard', 'finished')),
	CONSTRAINT "games_pin_format" CHECK ("pin" ~ '^[0-9]{6}$')
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "game"."players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"provider_user_id" text NOT NULL,
	"display_name" text NOT NULL,
	"avatar_url" text,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"kicked_at" timestamp with time zone,
	CONSTRAINT "players_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "game"."games"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "game"."answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"question_id" text NOT NULL,
	"payload" jsonb NOT NULL,
	"accuracy" numeric(5, 4) NOT NULL,
	"points" integer NOT NULL,
	"answer_time_ms" integer NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "answers_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "game"."games"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "answers_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "game"."players"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "game"."results_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"payload" jsonb NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"delivered_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "results_outbox_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "game"."games"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "game"."rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "games_idempotency_key_key" ON "game"."games" USING btree ("idempotency_key");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "games_active_pin_key" ON "game"."games" USING btree ("pin") WHERE "pin" is not null and "status" <> 'finished';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "games_finished_at_idx" ON "game"."games" USING btree ("finished_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "players_game_provider_user_key" ON "game"."players" USING btree ("game_id","provider","provider_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "players_game_id_idx" ON "game"."players" USING btree ("game_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "answers_game_question_player_key" ON "game"."answers" USING btree ("game_id","question_id","player_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "answers_game_question_idx" ON "game"."answers" USING btree ("game_id","question_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "answers_player_id_idx" ON "game"."answers" USING btree ("player_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "results_outbox_game_id_key" ON "game"."results_outbox" USING btree ("game_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "results_outbox_pending_idx" ON "game"."results_outbox" USING btree ("next_attempt_at") WHERE "delivered_at" is null;
--> statement-breakpoint

-- Row level security: enabled everywhere, and the only policies are scoped to
-- game_app (no policy for anon, authenticated, or PUBLIC).
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['games', 'players', 'answers', 'results_outbox', 'rate_limits'] LOOP
    EXECUTE format('ALTER TABLE game.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS game_app_all ON game.%I', t);
    EXECUTE format(
      'CREATE POLICY game_app_all ON game.%I AS PERMISSIVE FOR ALL TO game_app USING (true) WITH CHECK (true)',
      t
    );
  END LOOP;
END
$$;
--> statement-breakpoint

-- Privileges: game_app gets the game schema and nothing else.
REVOKE ALL ON SCHEMA game FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA game FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA game TO game_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA game TO game_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA game GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO game_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA game GRANT USAGE, SELECT ON SEQUENCES TO game_app;
--> statement-breakpoint
DO $$
BEGIN
  -- The migration history is for the migrating role only.
  IF to_regclass('game.__drizzle_migrations') IS NOT NULL THEN
    REVOKE ALL ON TABLE game.__drizzle_migrations FROM game_app;
  END IF;
END
$$;
--> statement-breakpoint

-- Supabase API roles: no access to anything in game (skipped when the roles do
-- not exist, e.g. on plain Postgres).
DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA game FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA game FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA game FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA game FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA game REVOKE ALL ON TABLES FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA game REVOKE ALL ON SEQUENCES FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA game REVOKE ALL ON FUNCTIONS FROM %I', r);
    END IF;
  END LOOP;
END
$$;
