import { LoginOptions } from '@/components/game/login-options';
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

export default function LoginPage() {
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
            <CardTitle className="text-3xl">سجّل الدخول للعب</CardTitle>
            <CardDescription>
              نستخدم حسابك لعرض اسمك في لوحة النتائج
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense>
              <LoginOptions />
            </Suspense>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
