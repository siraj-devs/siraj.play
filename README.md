# Siraj Play

The live quiz runtime for Siraj. The base app (`siraj-v0`) sends a signed
snapshot of a quiz; this app creates a game, players join with a 6-digit PIN
(42, Discord, or as a guest after host approval), the host runs the game on a
big screen, and the final results are sent back to the base app.

- Next.js 16 (App Router, Cache Components) on the Node runtime, bun as the
  package manager.
- Postgres via Drizzle, in its own `game` schema of the base app's Supabase
  project, accessed only by the `game_app` role.
- Supabase Realtime **Broadcast** for live updates (anon key only). No Supabase
  Auth, no supabase-js data access, no service role key.
- Arabic only (RTL). UI copy is inlined in React components under `src/`. Fonts:
  Tajawal (body) + Kufam (titles). Palette is grayscale + teal (`brand-*` aliases
  teal); solid CTAs use `brand-800+` for AA on white.

## Setup

```bash
bun install
cp .env.example .env.local   # then fill it in (see below)
bun run db:migrate           # creates schema `game`, role `game_app`, tables
bun run dev                  # http://localhost:3001
```

| Script                                           | What it does                                               |
| ------------------------------------------------ | ---------------------------------------------------------- |
| `bun run dev`                                    | Dev server on port 3001 (the base app uses 3000)           |
| `bun run lint` / `typecheck` / `test`            | ESLint, `tsc` (after `next typegen`), Vitest               |
| `bun run format` / `format:check`                | Prettier                                                   |
| `bun run db:generate`                            | Generate a migration from `src/db/schema.ts`               |
| `bun run db:migrate`                             | Apply migrations locally (`.env.local`)                    |
| `bun run db:deploy [--yes]`                      | Apply migrations to the remote project (`.env.production`) |
| `bun run dev:simulate [--players N] [--no-play]` | Act as the base app end to end (see below)                 |

Use `bun run test` (Vitest), not `bun test`.

## Environment

`src/env.ts` validates everything with zod at startup. `.env.example` lists
every variable with comments.

| File              | Used by                                               | Committed |
| ----------------- | ----------------------------------------------------- | --------- |
| `.env.example`    | Template                                              | yes       |
| `.env.local`      | `bun run dev`, `db:migrate`, `dev:simulate`           | no        |
| `.env.production` | `db:deploy` only: `DATABASE_DIRECT_URL` of the remote | no        |

In production (Vercel or similar), set the runtime variables in the host's
environment settings. CI can export `DATABASE_DIRECT_URL` instead of using
`.env.production`.

Two database URLs, on purpose:

- `DATABASE_URL`: runtime, as `game_app`, through the Supavisor **transaction
  pooler** (port 6543). On Supabase the username is `game_app.<project-ref>`.
- `DATABASE_DIRECT_URL`: migrations only, as `postgres`, through the **direct**
  connection (`db.<project-ref>.supabase.co:5432`) or the **session pooler**
  (port 5432) if your network has no IPv6. Never port 6543.

`PLAY_APP_SHARED_SECRET` must equal the base app's value. Generate secrets with
`openssl rand -hex 32`.

## Database and the `game_app` role

The app owns only the `game` schema. It never reads or references `public`.

The first migration (`drizzle/0000_init.sql`) is safe to re-run. It:

1. creates schema `game`;
2. creates the role `game_app` (`LOGIN`, **no password**, no inherited
   privileges) if it doesn't exist;
3. creates the tables (`games`, `players`, `answers`, `results_outbox`,
   `rate_limits`) and indexes;
4. enables RLS on every table with a single policy `TO game_app`, so `anon` and
   `authenticated` get nothing even if grants were added by mistake;
5. grants `game_app` usage on `game` and CRUD on its tables only, revokes
   everything from `PUBLIC`, `anon`, and `authenticated`, and hides the
   migration history table from `game_app`.

Migration history is stored in `game.__drizzle_migrations`, separate from the
base app's Supabase CLI history. Don't use `supabase db push` or
`supabase migration up` for this schema.

### Setting the `game_app` password

The migration never sets a password. After the first `db:migrate` (or
`db:deploy`), connect as `postgres` (SQL editor or `psql`) and run:

```sql
ALTER ROLE game_app WITH PASSWORD '<a strong password you generate>';
```

Then put it in `DATABASE_URL`:

```bash
# Local Supabase (supabase start)
DATABASE_URL=postgresql://game_app:<password>@127.0.0.1:54322/postgres
# Hosted Supabase, transaction pooler
DATABASE_URL=postgresql://game_app.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
```

Rotate it the same way. Never commit it.

### Migrations

```bash
bun run db:generate          # after editing src/db/schema.ts
bun run db:migrate           # local, reads .env.local
bun run db:deploy            # remote, reads .env.production; asks to confirm
bun run db:deploy --yes      # non-interactive (CI)
```

Both print the target as `user@host:port/db` (never the password) and refuse
the transaction pooler. Locally, a non-localhost target also asks for
confirmation.

Keep later migrations consistent with the first one: tables in `game`, RLS
enabled, a `game_app_all` policy `TO game_app`, and no grants to `anon` or
`authenticated`. Default privileges cover new tables created by `postgres`.

### Supabase project settings

- **Data API**: don't add `game` to the exposed schemas. The app talks to
  Postgres directly.
- **Realtime**: the app uses public Broadcast channels (`game:{gameId}`), so
  public channel access must be allowed (Realtime settings, "private channels
  only" off). Only the server publishes, through the Broadcast HTTP API.
  Clients treat events as hints and resync from `GET /api/games/{id}/state`,
  so a spoofed message can't change what a client ends up showing.

## Contract with the base app

All server-to-server requests are signed like `siraj-v0/src/lib/play-app/sign.ts`:

- `X-Timestamp`: unix milliseconds, accepted within ±5 minutes.
- `X-Signature`: `hex(HMAC_SHA256(PLAY_APP_SHARED_SECRET, "${timestamp}.${rawBody}"))`,
  compared in constant time.

### `POST /api/games`

Signed, with an `Idempotency-Key` header. The body is a `GameSnapshot`
(`src/types/game-snapshot.ts`, copied from the base app), validated with zod.

- `201 {gameId, pin, hostUrl}` on creation.
- `200` with the same game when the same key and body are replayed.
- `422 idempotency_conflict` when the key is reused with a different body.
- `400` invalid snapshot, `401` bad signature.

The PIN is 6 digits and unique among games that aren't finished.

### `POST /api/games/{gameId}/host-link`

Signed, empty body. Returns `{hostUrl}` with a fresh token; `404` if the game
doesn't exist or is finished.

`hostUrl` is `${APP_URL}/host/{gameId}?token=…`, where the token is a JWT
`{gameId, hostId, role: 'host'}` valid for 2 minutes. Opening it exchanges the
token for a 12-hour httpOnly host cookie and redirects to `/host/{gameId}`
without the token.

### Results: `POST ${BASE_APP_URL}/api/play/results`

Sent once a game finishes, signed the same way:

```json
{
  "gameId": "…",
  "sessionId": "<snapshot.source.sessionId>",
  "finishedAt": "ISO-8601",
  "questionCount": 10,
  "players": [
    {
      "provider": "42",
      "providerUserId": "…",
      "displayName": "…",
      "rank": 1,
      "score": 8450,
      "correctCount": 8,
      "totalAnswerTimeMs": 52000
    }
  ]
}
```

"Correct" means accuracy 1. Results go through `game.results_outbox`: the
first attempt happens right after the game ends, and failures are retried by
the cron job with exponential backoff (30 s, 1 min, 2 min, … up to 6 h). Any
2xx response counts as delivered, so the receiver should be idempotent on
`gameId`. In development the payload is also logged.

### Cron

Both endpoints require `Authorization: Bearer $CRON_SECRET` (POST; GET is
accepted too for schedulers that can only GET):

- `/api/cron/deliver-results`: retries due results. Every minute or so.
- `/api/cron/cleanup`: finishes games abandoned for more than 24 hours, deletes
  finished games older than 30 days once their results are delivered, and
  prunes rate limit rows. Daily.

## Game flow

`lobby → question → reveal → leaderboard → question → … → finished`

- The server owns timing (`question_deadline_at`) and scoring. Answers after
  the deadline are rejected, one answer per player per question.
- Host actions send the state they expect (`{status, questionIndex}`), and the
  game row is locked, so double clicks and retries are no-ops.
- Score per answer (`standard` mode):
  `round(points × accuracy × speed)`, where speed falls linearly from 1 to
  0.5 over the time limit. `fixed` mode skips the speed factor; `none` gives 0.
  Choice and true/false accuracy is 0 or 1; multi-choice gives partial credit
  minus wrong picks; puzzle is the share of items in the right place; slider
  is 1 within tolerance, falling to 0.
- Ties share a rank (by score, then total answer time).

Pages: `/` (join with PIN), `/login`, `/guest` (nickname), `/play/{gameId}`
(players, mobile first), `/host/{gameId}` (big screen with PIN, QR code,
controls).

## Guest join (host approval)

Guest join is built into every game (no setting, no snapshot flag). 42 and
Discord stay the primary way in on `/login`; below them a secondary link opens
`/guest` with the PIN.

1. `POST /api/guest/join` `{pin, nickname}` — rate limited per IP. Creates a
   player with `provider: 'guest'`, a random UUID as `provider_user_id`, and
   `status: 'pending'`, then sets a signed session cookie scoped to that game.
2. The guest sees a waiting screen on `/play/{id}` and can
   `POST /api/guest/cancel` while pending. They also poll
   `GET /api/games/{id}/state` every 2s (and listen for `join_decision`).
3. Host: `GET /api/games/{id}/guests/pending` (nicknames), and host actions
   `approve_guest` / `decline_guest` / `approve_all_guests`.
4. Approved guests behave like any late joiner. Declined/kicked sessions cannot
   request again for that game (clearing the cookie starts a new identity).

Limits and rules:

- Nicknames: 2–20 chars after trim/collapse, at least one letter or digit
  (Arabic/Latin input allowed; messages are Arabic), no control/zero-width
  chars, basic Arabic/English-word profanity filter, unique per game
  case-insensitively among non-declined players.
- At most 20 pending requests per game. Pending older than 10 minutes expire
  lazily (treated as declined when listed or checked).
- Only `status: 'approved'` players appear in lists, answer counts, “all
  answered”, leaderboard, scoring, and the results payload. Others cannot
  submit answers. `kick` sets `status: 'kicked'`.
- Realtime on `game:{gameId}`: `join_request_count` (count only) and
  `join_decision` (`playerId` + `approved`|`declined`, no names). Approved
  guests also emit `player_joined`. Hosts fetch nicknames only via the
  authenticated pending endpoint.

Results include approved guests with `provider: "guest"` and their nickname;
every other field of the payload is unchanged.

## OAuth apps

- **42** (intra.42.fr → API → new app): redirect URI
  `${APP_URL}/api/auth/callback/42`, scope `public`.
- **Discord** (discord.com/developers → OAuth2): redirect
  `${APP_URL}/api/auth/callback/discord`, scope `identify`. Uses PKCE.

Both use a signed `state` cookie. Sessions are signed httpOnly cookies
(7 days). Guest sessions are the same cookie kind but include `gameId`.

## Simulating the base app

With the app running (`bun run dev`) and the same `.env.local`:

```bash
bun run dev:simulate               # full game with 3 oauth bots + guests
bun run dev:simulate --players 6
bun run dev:simulate --no-play     # only create the game and print the host link
```

It:

1. starts a receiver on `BASE_APP_URL` (keep it `http://localhost:4100`) that
   verifies the signature and prints the results;
2. builds a snapshot with all five question types, signs it, and POSTs it,
   checking the idempotent replay, the key-reuse conflict, and a forged
   signature;
3. calls `host-link` and prints the host URL. Open it within 2 minutes to
   watch on the host screen;
4. unless `--no-play`, exchanges the host link, joins oauth bots, has one
   guest request then get approved (and one declined), plays every question,
   and waits for the results webhook (asserting the approved guest appears
   with `provider: "guest"`).

## Security notes

- Server-to-server: HMAC signatures, timestamp window, constant-time checks.
- Cookie-authenticated `POST` routes require a same-origin `Origin` (CSRF);
  cookies are `SameSite=Lax`, httpOnly, and `Secure` when `APP_URL` is https.
- Rate limits (in Postgres): join by IP and by user, guest join by IP, answers
  per player. Wrong PINs get one generic error.
- Pending guest nicknames are never broadcast; only the host API returns them.
- Clients never receive correct answers before a question is closed.
- Tokens and secrets are never logged; the host token is removed from the URL
  right after the exchange (`Referrer-Policy: no-referrer`).
