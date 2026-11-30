'use client';

import { buttonClasses } from '@/components/ui/button';
import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-kufam text-3xl font-bold">الصفحة غير موجودة</h1>
      <Link href="/" className={buttonClasses({ variant: 'outline' })}>
        العودة للرئيسية
      </Link>
    </main>
  );
}
