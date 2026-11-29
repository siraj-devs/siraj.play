import { GuestJoinForm } from '@/components/game/guest-join-form';
import { LanguageToggle } from '@/components/game/language-toggle';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { getDictionary, isLocale } from '@/lib/i18n';
import Link from 'next/link';
import { Suspense } from 'react';

export default async function GuestPage({
  params,
}: PageProps<'/[locale]/guest'>) {
  const { locale } = await params;
  const t = getDictionary(isLocale(locale) ? locale : 'ar');

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-md items-center justify-between px-4 py-3">
        <Link href="/" className="text-xl font-bold text-primary">
          {t.appName}
        </Link>
        <LanguageToggle />
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 pb-16">
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-3xl">{t.guest.title}</CardTitle>
            <CardDescription>{t.guest.subtitle}</CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense>
              <GuestJoinForm />
            </Suspense>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
