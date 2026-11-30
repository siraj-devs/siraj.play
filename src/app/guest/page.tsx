import { GuestJoinForm } from '@/components/game/guest-join-form';
import { Logo } from '@/components/logo';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import Link from 'next/link';
import { Suspense } from 'react';

export default function GuestPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-md items-center justify-center px-4 py-3">
        <Link href="/" aria-label="الرئيسية">
          <Logo className="h-10 w-auto text-foreground" />
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 pb-16">
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-3xl">انضم كضيف</CardTitle>
            <CardDescription>
              اختر اسمًا يظهر على الشاشة. يحتاج المضيف إلى الموافقة.
            </CardDescription>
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
