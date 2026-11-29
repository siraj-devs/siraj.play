'use client';

import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { buttonClasses } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/components/ui/cn';
import { Spinner } from '@/components/ui/spinner';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/api-client';
import type { GameStateView, MyResult } from '@/lib/game/types';
import { useI18n } from '@/lib/i18n/client';
import type { AnswerPayload } from '@/lib/scoring/payload';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Countdown } from './countdown';
import { GameShell } from './game-shell';
import { GuestDeclined, GuestWaiting } from './guest-waiting';
import { Leaderboard } from './leaderboard';
import { QuestionInput } from './question-inputs';
import { useGameState, useRemaining } from './use-game-state';

export function PlayerGame({ initial }: { initial: GameStateView }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const { state, update, kicked, connection, resync, serverNow } =
    useGameState(initial);
  const remaining = useRemaining(state.questionDeadlineAt, serverNow);
  const [submitting, setSubmitting] = useState(false);

  if (kicked) {
    return (
      <GameShell title={state.title} connection={connection}>
        <Centered>
          <h2 className="text-2xl font-bold">{t.player.kickedTitle}</h2>
          <p className="text-muted-foreground">{t.errors.kicked}</p>
          <Link href="/" className={buttonClasses({ variant: 'outline' })}>
            {t.player.backHome}
          </Link>
        </Centered>
      </GameShell>
    );
  }

  if (state.me?.status === 'pending') {
    return (
      <GameShell title={state.title} connection={connection}>
        <GuestWaiting displayName={state.me.displayName} />
      </GameShell>
    );
  }

  if (state.me?.status === 'declined') {
    return (
      <GameShell title={state.title} connection={connection}>
        <GuestDeclined />
      </GameShell>
    );
  }

  const submit = async (payload: AnswerPayload) => {
    if (!state.question || submitting) return;
    setSubmitting(true);
    const result = await postJson(`/api/games/${state.gameId}/answer`, {
      questionId: state.question.id,
      payload,
    });
    setSubmitting(false);
    if (result.ok || result.error === 'already_answered') {
      update((view) =>
        view.me ? { ...view, me: { ...view.me, answeredCurrent: true } } : view,
      );
      return;
    }
    toast(t.errors[result.error], 'error');
    if (result.error === 'question_closed') void resync();
  };

  const me = state.me;

  return (
    <GameShell title={state.title} connection={connection}>
      <div aria-live="polite" className="sr-only">
        {statusAnnouncement(state, t)}
      </div>

      {state.status === 'lobby' && (
        <Centered>
          {me && (
            <Avatar
              src={me.avatarUrl}
              name={me.displayName}
              className="size-20 text-3xl"
            />
          )}
          <h2 className="text-3xl font-bold">{t.player.lobbyTitle}</h2>
          <p className="text-xl font-semibold">{me?.displayName}</p>
          <p className="text-muted-foreground">{t.player.seeYourName}</p>
          <p className="flex items-center gap-2 text-muted-foreground">
            <Spinner className="size-5" />
            {t.player.lobbyWaiting}
          </p>
        </Centered>
      )}

      {state.status === 'question' && state.question && (
        <section
          className="flex flex-1 flex-col gap-4"
          aria-labelledby="question-text"
        >
          <div className="flex items-center justify-between gap-3">
            <Badge variant="secondary">
              {t.common.question(
                (state.questionIndex ?? 0) + 1,
                state.questionCount,
              )}
            </Badge>
            <Countdown
              remainingMs={remaining}
              totalMs={state.question.timeLimitSec * 1000}
            />
          </div>
          <h2 id="question-text" className="text-2xl leading-snug font-bold">
            {state.question.text}
          </h2>
          {state.question.mediaUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- arbitrary remote media from the snapshot
            <img
              src={state.question.mediaUrl}
              alt=""
              className="max-h-48 w-full rounded-xl object-contain"
            />
          )}
          {me?.answeredCurrent ? (
            <Centered>
              <span className="flex size-16 animate-pop items-center justify-center rounded-full bg-success text-3xl text-success-foreground">
                ✓
              </span>
              <p className="text-2xl font-bold">{t.player.answerSent}</p>
              <p className="text-muted-foreground">{t.player.waitingOthers}</p>
            </Centered>
          ) : remaining <= 0 ? (
            <Centered>
              <p className="text-2xl font-bold">{t.player.timeUp}</p>
            </Centered>
          ) : (
            <QuestionInput
              key={state.question.id}
              question={state.question}
              disabled={submitting}
              submitting={submitting}
              onSubmit={submit}
            />
          )}
        </section>
      )}

      {state.status === 'reveal' && (
        <Centered>
          {me?.lastResult ? (
            <ResultCard result={me.lastResult} />
          ) : (
            <Spinner label={t.common.loading} />
          )}
          {state.reveal?.explanation && (
            <p className="max-w-md text-muted-foreground">
              {state.reveal.explanation}
            </p>
          )}
          <ScoreLine score={me?.score ?? 0} rank={me?.rank ?? null} />
        </Centered>
      )}

      {state.status === 'leaderboard' && (
        <div className="flex flex-1 flex-col items-center gap-6 pt-4">
          <ScoreLine score={me?.score ?? 0} rank={me?.rank ?? null} large />
          {state.leaderboard && (
            <Leaderboard
              entries={state.leaderboard}
              highlightId={me?.playerId}
              label={t.host.leaderboard}
            />
          )}
        </div>
      )}

      {state.status === 'finished' && (
        <div className="flex flex-1 flex-col items-center gap-6 pt-4 text-center">
          <h2 className="text-3xl font-bold">{t.player.finalTitle}</h2>
          {me?.rank && (
            <p className="text-xl font-semibold">
              {t.player.finalRank(me.rank, state.playerCount)}
            </p>
          )}
          <ScoreLine score={me?.score ?? 0} rank={null} large />
          {state.leaderboard && (
            <Leaderboard
              entries={state.leaderboard}
              highlightId={me?.playerId}
              label={t.host.podium}
            />
          )}
          <Link href="/" className={buttonClasses({ variant: 'outline' })}>
            {t.player.backHome}
          </Link>
        </div>
      )}
    </GameShell>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 animate-slide-up flex-col items-center justify-center gap-4 py-8 text-center">
      {children}
    </div>
  );
}

function ResultCard({ result }: { result: MyResult }) {
  const { t } = useI18n();
  const label = !result.answered
    ? t.player.noAnswer
    : result.correct
      ? t.player.correct
      : result.accuracy > 0
        ? t.player.partial
        : t.player.wrong;
  const tone = !result.answered
    ? 'bg-muted text-foreground'
    : result.correct
      ? 'bg-success text-success-foreground'
      : result.accuracy > 0
        ? 'bg-warning text-foreground'
        : 'bg-destructive text-destructive-foreground';

  return (
    <Card className={cn('w-full max-w-sm animate-pop border-0', tone)}>
      <CardContent className="flex flex-col items-center gap-2">
        <p className="text-3xl font-bold">{label}</p>
        <p className="text-4xl font-bold tabular-nums" dir="ltr">
          {t.player.earned(result.points)}
        </p>
      </CardContent>
    </Card>
  );
}

function ScoreLine({
  score,
  rank,
  large = false,
}: {
  score: number;
  rank: number | null;
  large?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className={cn('flex flex-col items-center gap-1', large && 'text-xl')}>
      <span className="text-muted-foreground">{t.player.yourScore}</span>
      <span
        className={cn(
          'font-bold tabular-nums',
          large ? 'text-5xl' : 'text-3xl',
        )}
        dir="ltr"
      >
        {score.toLocaleString('en')}
      </span>
      {rank !== null && (
        <span className="font-semibold">{t.player.yourRank(rank)}</span>
      )}
    </div>
  );
}

function statusAnnouncement(
  state: GameStateView,
  t: ReturnType<typeof useI18n>['t'],
): string {
  switch (state.status) {
    case 'lobby':
      return t.player.lobbyWaiting;
    case 'question':
      return t.common.question(
        (state.questionIndex ?? 0) + 1,
        state.questionCount,
      );
    case 'reveal':
      return state.me?.lastResult
        ? state.me.lastResult.correct
          ? t.player.correct
          : t.player.wrong
        : '';
    case 'leaderboard':
      return state.me?.rank
        ? t.player.yourRank(state.me.rank)
        : t.host.leaderboard;
    case 'finished':
      return t.player.finalTitle;
  }
}
