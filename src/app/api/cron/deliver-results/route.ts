import { apiError, apiOk, isCronAuthorized } from '@/lib/http';
import { deliverPendingResults } from '@/lib/results/outbox';

/** Retries undelivered results with exponential backoff. */
export async function POST(request: Request) {
  if (!isCronAuthorized(request)) return apiError('unauthenticated');
  return apiOk(await deliverPendingResults({ limit: 25 }));
}

export const GET = POST;
