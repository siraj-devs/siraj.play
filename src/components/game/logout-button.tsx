'use client';

import { Avatar } from '@/components/ui/avatar';
import { postJson } from '@/lib/api-client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** Header control: avatar that signs out on click. */
export function LogoutAvatar({
  displayName,
  avatarUrl,
}: {
  displayName: string;
  avatarUrl: string | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <button
      type="button"
      disabled={pending}
      aria-label="تسجيل الخروج"
      title="تسجيل الخروج"
      aria-busy={pending || undefined}
      onClick={async () => {
        setPending(true);
        await postJson('/api/auth/logout');
        router.refresh();
        setPending(false);
      }}
      className="cursor-pointer rounded-full outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
    >
      <Avatar src={avatarUrl} name={displayName} className="size-9" />
    </button>
  );
}
