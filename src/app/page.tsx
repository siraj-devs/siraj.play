import { JoinForm } from '@/components/game/join-form';
import { LogoutAvatar } from '@/components/game/logout-button';
import { Logo } from '@/components/logo';
import { cn } from '@/components/ui/cn';
import { Spinner } from '@/components/ui/spinner';
import { getPlayerSession } from '@/lib/auth/session';
import { Suspense } from 'react';

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <Suspense>
        <HomeHeader />
      </Suspense>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-8 px-4 pb-16">
        <h1 className="text-center font-kufam text-4xl font-black">
          مِضمار — حيث يبدأ التحدّي
        </h1>
        <Suspense fallback={<Spinner label="جارٍ التحميل…" />}>
          <HomeJoinForm />
        </Suspense>
      </main>
    </div>
  );
}

async function HomeHeader() {
  const session = await getPlayerSession();
  const user =
    session && session.provider !== 'guest'
      ? {
          displayName: session.displayName,
          avatarUrl: session.avatarUrl,
        }
      : null;

  return (
    <header
      className={cn(
        'mx-auto flex w-full max-w-md items-center px-4 py-4',
        user ? 'justify-between' : 'justify-center',
      )}
    >
      <Logo className="size-10 text-foreground" />
      {user && (
        <LogoutAvatar
          displayName={user.displayName}
          avatarUrl={user.avatarUrl}
        />
      )}
    </header>
  );
}

async function HomeJoinForm() {
  const session = await getPlayerSession();
  const signedIn = Boolean(session && session.provider !== 'guest');
  return <JoinForm signedIn={signedIn} />;
}
