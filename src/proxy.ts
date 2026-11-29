import { NextResponse, type NextRequest } from 'next/server';

const HOST_LINK = /^\/host\/([^/]+)\/?$/;

/**
 * `/host/{id}?token=…` (the base app's hostUrl) goes to the token exchange,
 * which sets the host cookie and redirects without the token.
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

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)',
  ],
};
