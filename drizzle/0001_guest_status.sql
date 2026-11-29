-- Guest join approval: player status + request timestamps.
-- Safe to re-run: every statement is idempotent. Keeps RLS and grants.

ALTER TABLE "game"."players"
  ADD COLUMN IF NOT EXISTS "status" text;
--> statement-breakpoint
ALTER TABLE "game"."players"
  ADD COLUMN IF NOT EXISTS "requested_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "game"."players"
  ADD COLUMN IF NOT EXISTS "decided_at" timestamp with time zone;
--> statement-breakpoint

-- Existing rows (and any NULL after a partial apply) are approved members.
UPDATE "game"."players"
SET
  "status" = 'approved',
  "requested_at" = coalesce("requested_at", "joined_at"),
  "decided_at" = coalesce("decided_at", "joined_at")
WHERE "status" IS NULL OR "status" NOT IN ('pending', 'approved', 'declined', 'kicked');
--> statement-breakpoint

-- Soft-kicked players from before this migration.
UPDATE "game"."players"
SET
  "status" = 'kicked',
  "decided_at" = coalesce("decided_at", "kicked_at", now())
WHERE "kicked_at" IS NOT NULL AND "status" = 'approved';
--> statement-breakpoint

ALTER TABLE "game"."players"
  ALTER COLUMN "status" SET DEFAULT 'approved';
--> statement-breakpoint
ALTER TABLE "game"."players"
  ALTER COLUMN "status" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "game"."players"
  ALTER COLUMN "requested_at" SET DEFAULT now();
--> statement-breakpoint
UPDATE "game"."players"
SET "requested_at" = coalesce("requested_at", "joined_at", now())
WHERE "requested_at" IS NULL;
--> statement-breakpoint
ALTER TABLE "game"."players"
  ALTER COLUMN "requested_at" SET NOT NULL;
--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'players_status_check'
      AND conrelid = 'game.players'::regclass
  ) THEN
    ALTER TABLE "game"."players"
      ADD CONSTRAINT "players_status_check"
      CHECK ("status" in ('pending', 'approved', 'declined', 'kicked'));
  END IF;
END
$$;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "players_game_status_idx"
  ON "game"."players" USING btree ("game_id", "status");
--> statement-breakpoint

-- RLS + grants: same pattern as 0000_init (idempotent).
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
  IF to_regclass('game.__drizzle_migrations') IS NOT NULL THEN
    REVOKE ALL ON TABLE game.__drizzle_migrations FROM game_app;
  END IF;
END
$$;
--> statement-breakpoint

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
