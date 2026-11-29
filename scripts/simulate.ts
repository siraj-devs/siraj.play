/**
 * Dev simulation of the base app: `bun run dev:simulate [--players 3] [--no-play]`
 *
 * 1. Starts a receiver on BASE_APP_URL that verifies and logs the results webhook.
 * 2. Signs and POSTs a snapshot with all five question types to /api/games,
 *    exactly like siraj-v0/src/lib/play-app/client.ts, and checks idempotency.
 * 3. Calls /api/games/{id}/host-link.
 * 4. Unless --no-play: exchanges the host link, joins bot players (session
 *    cookies signed with SESSION_SECRET), plays every question, and waits for
 *    the results webhook.
 *
 * Needs the app running (`bun run dev`) with the same .env.local.
 */
import { parse } from 'dotenv';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { z } from 'zod';
import { signPlayerSession } from '../src/lib/auth/tokens';
import type { GameStateView } from '../src/lib/game/types';
import type { AnswerPayload } from '../src/lib/scoring/payload';
import {
  signPlayAppRequest,
  verifyPlayAppSignature,
} from '../src/lib/signature';
import type {
  GameSnapshot,
  GameSnapshotQuestion,
} from '../src/types/game-snapshot';

// Env ----------------------------------------------------------------------

const fileEnv = existsSync('.env.local')
  ? parse(readFileSync('.env.local'))
  : {};
const envResult = z
  .object({
    APP_URL: z.url(),
    BASE_APP_URL: z.url(),
    PLAY_APP_SHARED_SECRET: z.string().min(32),
    SESSION_SECRET: z.string().min(32),
  })
  .safeParse({ ...fileEnv, ...process.env });
if (!envResult.success) {
  console.error(
    `✖ Invalid .env.local for the simulation:\n${z.prettifyError(envResult.error)}`,
  );
  process.exit(1);
}
const env = envResult.data;
const APP = env.APP_URL.replace(/\/+$/, '');

const args = process.argv.slice(2);
const play = !args.includes('--no-play');
const playersArg = args.indexOf('--players');
const botCount =
  playersArg >= 0 ? Math.max(1, Number(args[playersArg + 1]) || 3) : 3;

const log = (message: string) => console.log(`\x1b[36m[sim]\x1b[0m ${message}`);
const ok = (message: string) => console.log(`\x1b[32m  ✔\x1b[0m ${message}`);
function fail(message: string): never {
  console.error(`\x1b[31m  ✖ ${message}\x1b[0m`);
  process.exit(1);
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Results receiver -----------------------------------------------------------

let resolveResults: (payload: unknown) => void = () => {};
const resultsReceived = new Promise<unknown>((resolve) => {
  resolveResults = resolve;
});

function startReceiver() {
  const url = new URL(env.BASE_APP_URL);
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) {
    log(`BASE_APP_URL is ${url.origin}; not starting a local receiver.`);
    return null;
  }
  const port = Number(url.port || 80);
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const rawBody = Buffer.concat(chunks).toString('utf8');
      if (req.method !== 'POST' || req.url !== '/api/play/results') {
        res.writeHead(404).end();
        return;
      }
      const header = (name: string) => {
        const value = req.headers[name];
        return typeof value === 'string' ? value : null;
      };
      const valid = verifyPlayAppSignature({
        secret: env.PLAY_APP_SHARED_SECRET,
        timestamp: header('x-timestamp'),
        signature: header('x-signature'),
        rawBody,
      });
      if (!valid) {
        console.warn('[receiver] rejected results: invalid signature');
        res
          .writeHead(401, { 'Content-Type': 'application/json' })
          .end('{"error":"invalid signature"}');
        return;
      }
      const payload: unknown = JSON.parse(rawBody);
      console.log('\x1b[35m[receiver]\x1b[0m results received (signature OK):');
      console.dir(payload, { depth: null });
      res
        .writeHead(200, { 'Content-Type': 'application/json' })
        .end('{"ok":true}');
      resolveResults(payload);
    });
  });
  server.listen(port, () =>
    log(`Results receiver on ${url.origin}/api/play/results`),
  );
  return server;
}

// Snapshot -------------------------------------------------------------------

const uid = () => crypto.randomUUID();

function sampleSnapshot(): GameSnapshot {
  const base = { mediaUrl: null, explanation: null, points: 1000 };
  return {
    source: {
      app: 'base',
      sessionId: uid(),
      templateId: uid(),
      templateVersion: 3,
    },
    host: { hostId: uid(), displayName: 'Simulated Host' },
    settings: {
      timePerQuestionSec: 20,
      shuffleQuestions: false,
      shuffleOptions: true,
      pointsMode: 'standard',
    },
    title: 'اختبار المحاكاة',
    questions: [
      {
        ...base,
        id: uid(),
        position: 1,
        type: 'single_choice',
        text: 'ما عاصمة المغرب؟',
        timeLimitSec: 20,
        explanation: 'الرباط هي العاصمة الإدارية.',
        options: [
          { id: uid(), position: 1, text: 'الدار البيضاء', isCorrect: false },
          { id: uid(), position: 2, text: 'الرباط', isCorrect: true },
          { id: uid(), position: 3, text: 'مراكش', isCorrect: false },
          { id: uid(), position: 4, text: 'فاس', isCorrect: false },
        ],
      },
      {
        ...base,
        id: uid(),
        position: 2,
        type: 'multi_choice',
        text: 'أيّ هذه لغات برمجة؟',
        timeLimitSec: 25,
        options: [
          { id: uid(), position: 1, text: 'C', isCorrect: true },
          { id: uid(), position: 2, text: 'HTML', isCorrect: false },
          { id: uid(), position: 3, text: 'Rust', isCorrect: true },
          { id: uid(), position: 4, text: 'JSON', isCorrect: false },
        ],
      },
      {
        ...base,
        id: uid(),
        position: 3,
        type: 'true_false',
        text: 'الأرض كروية الشكل تقريبًا.',
        timeLimitSec: 10,
        options: [
          { id: uid(), position: 1, text: 'صح', isCorrect: true },
          { id: uid(), position: 2, text: 'خطأ', isCorrect: false },
        ],
      },
      {
        ...base,
        id: uid(),
        position: 4,
        type: 'puzzle',
        text: 'رتّب مراحل الترجمة',
        timeLimitSec: 30,
        items: [
          { id: uid(), position: 1, text: 'Preprocess' },
          { id: uid(), position: 2, text: 'Compile' },
          { id: uid(), position: 3, text: 'Assemble' },
          { id: uid(), position: 4, text: 'Link' },
        ],
      },
      {
        ...base,
        id: uid(),
        position: 5,
        type: 'slider',
        text: 'في أي عام تأسست 42؟',
        timeLimitSec: 20,
        points: 800,
        slider: {
          min: 2000,
          max: 2030,
          step: 1,
          correctValue: 2013,
          tolerance: 1,
          unit: 'سنة',
        },
      },
    ],
  };
}

// HTTP -----------------------------------------------------------------------

async function signedPost(
  path: string,
  body: unknown,
  extra: Record<string, string> = {},
) {
  const rawBody = JSON.stringify(body);
  const timestamp = String(Date.now());
  return fetch(`${APP}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Timestamp': timestamp,
      'X-Signature': signPlayAppRequest(
        env.PLAY_APP_SHARED_SECRET,
        timestamp,
        rawBody,
      ),
      ...extra,
    },
    body: rawBody,
    redirect: 'error',
  });
}

const createGameResponse = z.object({
  gameId: z.uuid(),
  pin: z.string().regex(/^\d{6}$/),
  hostUrl: z.url(),
});

async function cookieRequest<T>(
  cookie: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; data: T }> {
  const response = await fetch(`${APP}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Cookie: cookie,
      Origin: APP,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    data: (await response.json().catch(() => null)) as T,
  };
}

// Bots -----------------------------------------------------------------------

function botAnswer(
  question: GameSnapshotQuestion,
  skill: number,
): AnswerPayload {
  const smart = Math.random() < skill;
  switch (question.type) {
    case 'single_choice':
    case 'true_false': {
      const pick = smart
        ? question.options.find((o) => o.isCorrect)!
        : question.options[Math.floor(Math.random() * question.options.length)];
      return { type: question.type, optionId: pick.id };
    }
    case 'multi_choice': {
      const ids = question.options
        .filter((o) => (smart ? o.isCorrect : Math.random() < 0.5))
        .map((o) => o.id);
      return {
        type: 'multi_choice',
        optionIds: ids.length ? ids : [question.options[0].id],
      };
    }
    case 'puzzle': {
      const order = [...question.items]
        .sort((a, b) => a.position - b.position)
        .map((i) => i.id);
      if (!smart) [order[0], order[1]] = [order[1], order[0]];
      return { type: 'puzzle', order };
    }
    case 'slider': {
      const { min, max, step, correctValue } = question.slider;
      const offset = smart ? 0 : Math.round((Math.random() - 0.5) * 10) * step;
      return {
        type: 'slider',
        value: Math.min(max, Math.max(min, correctValue + offset)),
      };
    }
  }
}

// Main -----------------------------------------------------------------------

async function main() {
  const receiver = startReceiver();
  const snapshot = sampleSnapshot();
  const idempotencyKey = uid();

  log(`POST ${APP}/api/games`);
  const created = await signedPost('/api/games', snapshot, {
    'Idempotency-Key': idempotencyKey,
  }).catch((error: Error) =>
    fail(`Is the app running on ${APP}? (${error.message})`),
  );
  if (created.status !== 201)
    fail(`expected 201, got ${created.status}: ${await created.text()}`);
  const game = createGameResponse.parse(await created.json());
  ok(`created game ${game.gameId}, PIN ${game.pin}`);

  const replay = await signedPost('/api/games', snapshot, {
    'Idempotency-Key': idempotencyKey,
  });
  const replayed = createGameResponse.parse(await replay.json());
  if (replay.status !== 200 || replayed.gameId !== game.gameId)
    fail('idempotent replay returned another game');
  ok('same Idempotency-Key returns the same game');

  const conflict = await signedPost(
    '/api/games',
    { ...snapshot, title: 'changed' },
    {
      'Idempotency-Key': idempotencyKey,
    },
  );
  if (conflict.status !== 422)
    fail(`reused key with another body: expected 422, got ${conflict.status}`);
  ok('reused key with a different body is rejected (422)');

  const forged = await fetch(`${APP}/api/games`, {
    method: 'POST',
    headers: {
      'X-Timestamp': String(Date.now()),
      'X-Signature': '0'.repeat(64),
      'Idempotency-Key': uid(),
    },
    body: JSON.stringify(snapshot),
  });
  if (forged.status !== 401)
    fail(`bad signature: expected 401, got ${forged.status}`);
  ok('invalid signature is rejected (401)');

  const link = await signedPost(`/api/games/${game.gameId}/host-link`, {});
  const { hostUrl } = z.object({ hostUrl: z.url() }).parse(await link.json());
  ok(`host-link: ${hostUrl.replace(/token=[^&]+/, 'token=…')}`);
  const missing = await signedPost(`/api/games/${uid()}/host-link`, {});
  if (missing.status !== 404)
    fail(`host-link for unknown game: expected 404, got ${missing.status}`);
  ok('host-link for an unknown game is 404');

  log(`Open the host screen: ${hostUrl}`);
  if (!play) {
    receiver?.close();
    return;
  }

  // Host cookie from the token exchange.
  const exchange = await fetch(hostUrl, { redirect: 'manual' });
  const hostCookie = exchange.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .find((value) => value.startsWith(`play_host_${game.gameId}=`));
  if (!hostCookie)
    fail(
      `host token exchange did not set a cookie (status ${exchange.status})`,
    );
  if (exchange.headers.get('location')?.includes('token='))
    fail('token left in the redirect URL');
  ok('host link exchanged for a host cookie, token removed from the URL');

  const bots = await Promise.all(
    Array.from({ length: botCount }, async (_, i) => {
      const token = await signPlayerSession(env.SESSION_SECRET, {
        provider: i % 2 === 0 ? '42' : 'discord',
        providerUserId: `sim-${game.gameId.slice(0, 8)}-${i}`,
        displayName: `Bot ${i + 1}`,
        avatarUrl: null,
      });
      return {
        name: `Bot ${i + 1}`,
        cookie: `play_session=${token}`,
        skill: 0.9 - i * 0.25,
        kind: 'oauth' as const,
      };
    }),
  );

  const wrongPin = await cookieRequest<{ error: string }>(
    bots[0].cookie,
    '/api/join',
    {
      pin: game.pin === '999999' ? '999998' : '999999',
    },
  );
  if (wrongPin.status !== 404)
    fail(`wrong PIN: expected 404, got ${wrongPin.status}`);
  ok('wrong PIN gets a generic error');

  for (const bot of bots) {
    const joined = await cookieRequest<{ gameId: string }>(
      bot.cookie,
      '/api/join',
      { pin: game.pin },
    );
    if (joined.status !== 200 || joined.data.gameId !== game.gameId)
      fail(`${bot.name} could not join`);
  }
  ok(`${bots.length} oauth bots joined`);

  // Guest who will be approved, plus one who will be declined.
  const guestJoin = await fetch(`${APP}/api/guest/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: APP },
    body: JSON.stringify({ pin: game.pin, nickname: 'Guest Ace' }),
  });
  if (guestJoin.status !== 200)
    fail(`guest join failed: ${guestJoin.status} ${await guestJoin.text()}`);
  const guestCookie = guestJoin.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .find((value) => value.startsWith('play_session='));
  if (!guestCookie) fail('guest join did not set a session cookie');
  const guestBody = z
    .object({ gameId: z.uuid(), playerId: z.uuid() })
    .parse(await guestJoin.json());

  const declinedJoin = await fetch(`${APP}/api/guest/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: APP },
    body: JSON.stringify({ pin: game.pin, nickname: 'Guest Nope' }),
  });
  if (declinedJoin.status !== 200)
    fail(`second guest join failed: ${declinedJoin.status}`);
  const declinedBody = z
    .object({ gameId: z.uuid(), playerId: z.uuid() })
    .parse(await declinedJoin.json());
  ok('two guests requested to join');

  const hostState = async () =>
    (
      await cookieRequest<GameStateView>(
        hostCookie,
        `/api/games/${game.gameId}/state`,
      )
    ).data;
  const host = (action: string, body: object = {}) =>
    cookieRequest<{ changed?: boolean; error?: string }>(
      hostCookie,
      `/api/games/${game.gameId}/host/${action}`,
      body,
    );

  const pending = await cookieRequest<{ guests: { id: string }[] }>(
    hostCookie,
    `/api/games/${game.gameId}/guests/pending`,
  );
  if (pending.status !== 200 || pending.data.guests.length < 2)
    fail(`expected pending guests, got ${JSON.stringify(pending.data)}`);

  const approved = await host('approve_guest', {
    playerId: guestBody.playerId,
  });
  if (approved.status !== 200)
    fail(`approve guest failed: ${JSON.stringify(approved.data)}`);
  const declined = await host('decline_guest', {
    playerId: declinedBody.playerId,
  });
  if (declined.status !== 200)
    fail(`decline guest failed: ${JSON.stringify(declined.data)}`);
  ok('host approved one guest and declined the other');

  const players = [
    ...bots,
    {
      name: 'Guest Ace',
      cookie: guestCookie,
      skill: 0.85,
      kind: 'guest' as const,
    },
  ];

  const started = await host('start', {
    expected: { status: 'lobby', questionIndex: null },
  });
  if (started.status !== 200)
    fail(`start failed: ${JSON.stringify(started.data)}`);
  const doubleStart = await host('start', {
    expected: { status: 'lobby', questionIndex: null },
  });
  if (doubleStart.data.changed !== false) fail('a second start was applied');
  ok('game started (a repeated start is a no-op)');

  for (;;) {
    const state = await hostState();
    if (state.status === 'finished') break;
    if (state.status !== 'question' || !state.question)
      fail(`unexpected state ${state.status}`);
    const view = state.question!;
    if (JSON.stringify(view).match(/isCorrect|correctValue|tolerance/))
      fail('question leaked answers');
    const question = snapshot.questions.find((q) => q.id === view.id)!;
    log(
      `Q${(state.questionIndex ?? 0) + 1} ${question.type}: ${question.text}`,
    );

    const early = await host('close', {
      expected: { status: 'question', questionIndex: state.questionIndex },
    });
    if (early.status !== 409)
      fail(`early close without force should be refused, got ${early.status}`);

    for (const bot of players) {
      await sleep(150 + Math.random() * 400);
      const payload = botAnswer(question, bot.skill);
      const answered = await cookieRequest(
        bot.cookie,
        `/api/games/${game.gameId}/answer`,
        {
          questionId: question.id,
          payload,
        },
      );
      if (answered.status !== 200)
        fail(`${bot.name} answer rejected: ${JSON.stringify(answered.data)}`);
    }
    const duplicate = await cookieRequest<{ error: string }>(
      bots[0].cookie,
      `/api/games/${game.gameId}/answer`,
      {
        questionId: question.id,
        payload: botAnswer(question, 1),
      },
    );
    if (duplicate.data.error !== 'already_answered')
      fail('duplicate answer was not rejected');

    // Everyone answered, so a normal (unforced) close is accepted.
    const closed = await host('close', {
      expected: { status: 'question', questionIndex: state.questionIndex },
    });
    if (closed.status !== 200)
      fail(`close failed: ${JSON.stringify(closed.data)}`);
    const revealState = await hostState();
    const reveal = revealState.reveal?.distribution;
    ok(
      `revealed: correct ${reveal?.correct}, partial ${reveal?.partial}, wrong ${reveal?.wrong}`,
    );

    const playerView = (
      await cookieRequest<GameStateView>(
        bots[0].cookie,
        `/api/games/${game.gameId}/state`,
      )
    ).data;
    ok(
      `${bots[0].name}: +${playerView.me?.lastResult?.points ?? 0} (total ${playerView.me?.score ?? 0})`,
    );

    await host('next', {
      expected: { status: 'reveal', questionIndex: state.questionIndex },
    });
    const board = await hostState();
    ok(
      `leaderboard: ${(board.leaderboard ?? []).map((e) => `${e.rank}. ${e.displayName} ${e.score}`).join(' | ')}`,
    );
    await host('next', {
      expected: { status: 'leaderboard', questionIndex: state.questionIndex },
    });
  }
  ok('game finished');

  if (receiver) {
    const timeout = sleep(20_000).then(() => null);
    const early = await Promise.race([
      resultsReceived,
      sleep(100).then(() => null),
    ]);
    if (!early) log('Waiting for the results webhook…');
    const payload = await Promise.race([resultsReceived, timeout]);
    if (!payload) {
      log(
        'No results yet. They stay in game.results_outbox; trigger a retry with:',
      );
      log(
        `  curl -X POST -H "Authorization: Bearer $CRON_SECRET" ${APP}/api/cron/deliver-results`,
      );
    } else {
      const results = z
        .object({
          players: z.array(
            z.object({
              provider: z.string(),
              displayName: z.string(),
            }),
          ),
        })
        .parse(payload);
      const guest = results.players.find((p) => p.provider === 'guest');
      if (!guest || guest.displayName !== 'Guest Ace')
        fail('results payload missing the approved guest');
      if (results.players.some((p) => p.displayName === 'Guest Nope'))
        fail('declined guest must not appear in results');
      ok('results include the approved guest (provider: guest)');
    }
    receiver.close();
  }
}

main().catch((error: unknown) =>
  fail(error instanceof Error ? error.message : String(error)),
);
