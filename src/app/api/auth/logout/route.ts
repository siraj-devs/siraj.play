import { clearPlayerSession } from '@/lib/auth/session';
import { apiError, apiOk, isSameOrigin } from '@/lib/http';

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return apiError('forbidden');
  await clearPlayerSession();
  return apiOk({ ok: true });
}
