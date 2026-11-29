'use client';

import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/components/ui/cn';
import { Dialog } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/api-client';
import type { GameStateView } from '@/lib/game/types';
import { useI18n } from '@/lib/i18n/client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnswerShape, tileColor } from './answer-shape';
import { Countdown } from './countdown';
import { GameShell } from './game-shell';
import { HostGuestRequests } from './host-guest-requests';
import { Leaderboard } from './leaderboard';
import { QrCode } from './qr-code';
import { RevealPanel } from './reveal-panel';
import { useGameState, useRemaining } from './use-game-state';

type HostActionName =
  | 'start'
  | 'close'
  | 'next'
  | 'end'
  | 'kick'
  | 'approve_guest'
  | 'decline_guest'
  | 'approve_all_guests';

export function HostGame({
  initial,
  joinUrl,
}: {
  initial: GameStateView;
  joinUrl: string;
}) {
  const { t } = useI18n();
  const { toast } = useToast();
  const { state, connection, resync, serverNow } = useGameState(initial);
  const remaining = useRemaining(state.questionDeadlineAt, serverNow);
  const [pending, setPending] = useState<HostActionName | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const closeRequested = useRef<number | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const act = useCallback(
    async (
      action: HostActionName,
      body: Record<string, unknown> = {},
      quiet = false,
    ) => {
      setPending(action);
      const result = await postJson<{ changed: boolean }>(
        `/api/games/${state.gameId}/host/${action}`,
        {
          expected: {
            status: state.status,
            questionIndex: state.questionIndex,
          },
          ...body,
        },
      );
      setPending(null);
      if (!result.ok && !quiet) toast(t.errors[result.error], 'error');
      void resync();
      return result;
    },
    [resync, state.gameId, state.questionIndex, state.status, t.errors, toast],
  );

  // Close the question when time is up or everyone answered. The server
  // refuses an early close, in which case we retry when it says to.
  const questionIndex =
    state.status === 'question' ? state.questionIndex : null;
  const timeUp = state.status === 'question' && remaining <= 0;
  const allAnswered =
    state.status === 'question' &&
    state.playerCount > 0 &&
    state.answerCount >= state.playerCount;

  useEffect(() => {
    if (questionIndex === null || (!timeUp && !allAnswered)) return;
    if (closeRequested.current === questionIndex) return;
    closeRequested.current = questionIndex;
    const attempt = async () => {
      const result = await act('close', {}, true);
      if (!result.ok && result.error === 'too_early') {
        closeRequested.current = null;
        retryTimer.current = setTimeout(
          () => void attempt(),
          Math.max(200, result.retryInMs ?? 500),
        );
      }
    };
    const timer = setTimeout(() => void attempt(), timeUp ? 300 : 600);
    return () => clearTimeout(timer);
  }, [act, allAnswered, questionIndex, timeUp]);

  useEffect(
    () => () => {
      if (retryTimer.current) clearTimeout(retryTimer.current);
    },
    [],
  );

  const endButton = state.status !== 'finished' && (
    <Button variant="ghost" size="sm" onClick={() => setConfirmEnd(true)}>
      {t.host.end}
    </Button>
  );

  const guestRequests =
    state.status !== 'finished' ? (
      <HostGuestRequests
        gameId={state.gameId}
        pendingCount={state.pendingGuestCount}
        onChanged={() => void resync()}
      />
    ) : null;

  const requestBadge =
    state.pendingGuestCount > 0 ? (
      <Badge variant="default" className="tabular-nums">
        {state.pendingGuestCount}
      </Badge>
    ) : null;

  return (
    <GameShell
      title={state.title}
      connection={connection}
      wide
      aside={
        <div className="flex items-center gap-2">
          {requestBadge}
          {endButton}
        </div>
      }
    >
      <div aria-live="polite" className="sr-only">
        {state.status === 'question'
          ? t.common.question(
              (state.questionIndex ?? 0) + 1,
              state.questionCount,
            )
          : state.status === 'leaderboard'
            ? t.host.leaderboard
            : state.status === 'finished'
              ? t.host.finishedTitle
              : ''}
      </div>

      {state.status === 'lobby' && (
        <div className="grid flex-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <Card className="flex flex-col items-center gap-6 p-8 text-center">
            <p className="text-2xl font-semibold" dir="ltr">
              {t.host.joinAt(new URL(joinUrl).host)}
            </p>
            <div>
              <p className="text-xl text-muted-foreground">{t.host.pin}</p>
              <p
                className="text-7xl font-black tracking-[0.15em] tabular-nums lg:text-8xl"
                dir="ltr"
              >
                {state.pin}
              </p>
            </div>
            {state.pin && (
              <QrCode
                value={`${joinUrl}/?pin=${state.pin}`}
                label={t.host.scanToJoin}
                className="size-56 rounded-xl lg:size-72"
              />
            )}
            <p className="text-muted-foreground">{t.host.scanToJoin}</p>
          </Card>

          <section
            className="flex flex-col gap-6"
            aria-labelledby="players-heading"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2
                id="players-heading"
                className="text-3xl font-bold"
                aria-live="polite"
              >
                {t.common.playersCount(state.playerCount)}
              </h2>
              <Button
                size="xl"
                disabled={state.playerCount === 0}
                loading={pending === 'start'}
                onClick={() => void act('start')}
              >
                {t.host.start}
              </Button>
            </div>
            {guestRequests}
            {state.players.length === 0 ? (
              <p className="py-12 text-center text-2xl text-muted-foreground">
                {t.host.waitingPlayers}
              </p>
            ) : (
              <ul className="flex flex-wrap gap-3">
                {state.players.map((player) => (
                  <li
                    key={player.id}
                    className="flex animate-pop items-center gap-2 rounded-full bg-card py-1 ps-1 pe-2 text-lg font-semibold shadow-sm"
                  >
                    <Avatar src={player.avatarUrl} name={player.displayName} />
                    {player.displayName}
                    {player.provider === 'guest' && (
                      <Badge variant="secondary" className="text-xs">
                        {t.host.guestBadge}
                      </Badge>
                    )}
                    <button
                      type="button"
                      aria-label={t.host.kick(player.displayName)}
                      onClick={() => void act('kick', { playerId: player.id })}
                      className="flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-destructive hover:text-destructive-foreground"
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {(state.status === 'question' || state.status === 'reveal') &&
        state.question && (
          <section
            className="flex flex-1 flex-col gap-6"
            aria-labelledby="host-question"
          >
            {guestRequests}
            <div className="flex items-center justify-between gap-4">
              <Badge variant="secondary" className="text-lg">
                {t.common.question(
                  (state.questionIndex ?? 0) + 1,
                  state.questionCount,
                )}
              </Badge>
              {state.status === 'question' && (
                <div className="flex items-center gap-6">
                  <div className="flex flex-col items-end gap-1 text-end">
                    <span
                      className="text-4xl font-bold tabular-nums"
                      aria-live="polite"
                    >
                      {state.answerCount} / {state.playerCount}
                    </span>
                    <span className="text-muted-foreground">
                      {t.host.answers}
                    </span>
                  </div>
                  <Countdown
                    size="lg"
                    remainingMs={remaining}
                    totalMs={state.question.timeLimitSec * 1000}
                  />
                </div>
              )}
            </div>

            <h2
              id="host-question"
              className="text-center text-4xl leading-tight font-bold lg:text-5xl"
            >
              {state.question.text}
            </h2>
            {state.question.mediaUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- arbitrary remote media from the snapshot
              <img
                src={state.question.mediaUrl}
                alt=""
                className="mx-auto max-h-72 rounded-2xl object-contain"
              />
            )}

            {state.status === 'question' && (
              <>
                <Progress
                  value={state.answerCount}
                  max={Math.max(1, state.playerCount)}
                  label={t.host.answers}
                />
                <QuestionPreview question={state.question} />
                <div className="mt-auto flex justify-end">
                  <Button
                    variant="outline"
                    size="lg"
                    loading={pending === 'close'}
                    onClick={() => void act('close', { force: true })}
                  >
                    {t.host.closeNow}
                  </Button>
                </div>
              </>
            )}

            {state.status === 'reveal' && (
              <>
                {state.reveal && (
                  <RevealPanel
                    question={state.question}
                    reveal={state.reveal}
                  />
                )}
                <div className="mt-auto flex justify-end">
                  <Button
                    size="xl"
                    loading={pending === 'next'}
                    onClick={() => void act('next')}
                  >
                    {t.host.showLeaderboard}
                  </Button>
                </div>
              </>
            )}
          </section>
        )}

      {state.status === 'leaderboard' && (
        <section
          className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6"
          aria-labelledby="lb"
        >
          {guestRequests}
          <h2 id="lb" className="text-center text-4xl font-bold">
            {t.host.leaderboard}
          </h2>
          <Leaderboard
            entries={state.leaderboard ?? []}
            large
            label={t.host.leaderboard}
          />
          <div className="mt-auto flex justify-end">
            <Button
              size="xl"
              loading={pending === 'next'}
              onClick={() => void act('next')}
            >
              {(state.questionIndex ?? 0) + 1 >= state.questionCount
                ? t.host.finish
                : t.host.nextQuestion}
            </Button>
          </div>
        </section>
      )}

      {state.status === 'finished' && (
        <section
          className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 text-center"
          aria-labelledby="final"
        >
          <h2 id="final" className="text-5xl font-black">
            {t.host.podium}
          </h2>
          <Leaderboard
            entries={state.leaderboard ?? []}
            large
            label={t.host.podium}
          />
          <p className="text-muted-foreground">{t.host.resultsSent}</p>
        </section>
      )}

      <Dialog
        open={confirmEnd}
        onClose={() => setConfirmEnd(false)}
        title={t.host.endConfirmTitle}
        description={t.host.endConfirmBody}
      >
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => setConfirmEnd(false)}>
            {t.host.cancel}
          </Button>
          <Button
            variant="destructive"
            loading={pending === 'end'}
            onClick={async () => {
              await act('end');
              setConfirmEnd(false);
            }}
          >
            {t.host.confirm}
          </Button>
        </div>
      </Dialog>
    </GameShell>
  );
}

/** What players see, without any hint of the answer. */
function QuestionPreview({
  question,
}: {
  question: NonNullable<GameStateView['question']>;
}) {
  const { t } = useI18n();
  if ('options' in question) {
    return (
      <ul
        className={cn(
          'grid gap-4',
          question.options.length > 2 && 'sm:grid-cols-2',
        )}
      >
        {question.options.map((option, index) => (
          <li
            key={option.id}
            className={cn(
              'flex min-h-20 items-center gap-4 rounded-2xl p-5 text-2xl font-bold text-white',
              tileColor(index),
            )}
          >
            <AnswerShape index={index} className="size-9" />
            {option.text}
          </li>
        ))}
      </ul>
    );
  }
  if (question.type === 'puzzle') {
    return (
      <div>
        <p className="mb-3 text-xl text-muted-foreground">
          {t.player.puzzleHint}
        </p>
        <ul className="flex flex-wrap justify-center gap-3">
          {question.items.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border-2 border-border bg-card px-5 py-3 text-2xl font-semibold"
            >
              {item.text}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return null;
}
