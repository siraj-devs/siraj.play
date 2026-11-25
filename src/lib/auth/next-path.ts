/** Only same-site relative paths are allowed as post-login redirects. */
export function safeNextPath(next: string | null | undefined): string {
  if (
    !next ||
    next.length > 500 ||
    !next.startsWith('/') ||
    next.startsWith('//') ||
    next.includes('\\') ||
    [...next].some((char) => char.charCodeAt(0) < 0x20)
  ) {
    return '/';
  }
  return next;
}
