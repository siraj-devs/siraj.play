import { JoinForm } from '@/components/game/join-form';
import { LanguageToggle } from '@/components/game/language-toggle';
import { LogoutButton } from '@/components/game/logout-button';
import { Spinner } from '@/components/ui/spinner';
import { getPlayerSession } from '@/lib/auth/session';
import { getDictionary, isLocale } from '@/lib/i18n';
import { Suspense } from 'react';

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  const t = getDictionary(isLocale(locale) ? locale : 'ar');

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-md items-center justify-between px-4 py-3">
        <span className="text-xl font-bold text-primary">{t.appName}</span>
        <div className="flex items-center gap-1">
          <Suspense>
            <SessionActions />
          </Suspense>
          <LanguageToggle />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-8 px-4 pb-16">
        <h1 className="text-center text-4xl font-black">{t.home.title}</h1>
        <Suspense fallback={<Spinner label={t.common.loading} />}>
          <HomeJoinForm />
        </Suspense>
      </main>
    </div>
  );
}

async function HomeJoinForm() {
  const session = await getPlayerSession();
  // Guest sessions are game-scoped; don't treat them as a global login.
  const signedInAs =
    session && session.provider !== 'guest' ? session.displayName : null;
  return <JoinForm signedInAs={signedInAs} />;
}

async function SessionActions() {
  const session = await getPlayerSession();
  return session && session.provider !== 'guest' ? <LogoutButton /> : null;
}
