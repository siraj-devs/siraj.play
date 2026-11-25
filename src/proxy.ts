import { NextResponse, type NextRequest } from 'next/server';
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE } from './lib/i18n/config';

const HOST_LINK = /^\/(?:(?:ar|en)\/)?host\/([^/]+)\/?$/;

/**
 * - `/host/{id}?token=…` (the base app's hostUrl) goes to the token exchange,
 *   which sets the host cookie and redirects without the token.
 * - Every other page is rewritten to `/{locale}/…` from the locale cookie
 *   (Arabic by default), so public URLs never carry a locale prefix.
 */
export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  const hostLink = pathname.match(HOST_LINK);
  const token = searchParams.get('token');
  if (hostLink && token) {
    const url = request.nextUrl.clone();
    url.pathname = `/api/host/session/${encodeURIComponent(hostLink[1])}`;
    url.search = new URLSearchParams({ token }).toString();
    return NextResponse.rewrite(url);
  }

  if (isLocale(pathname.split('/')[1])) return NextResponse.next();

  const cookie = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookie) ? cookie : DEFAULT_LOCALE;
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === '/' ? '' : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)',
  ],
};
