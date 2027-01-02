/** Check the input before URL normalization can erase credentials, delimiters or dot segments. */
export function trustedOrigin(base: string): string {
  const url = typeof base === 'string' && /^https?:\/\/[^/?#@\\\s\p{Cc}]+\/?$/iu.test(base)
    ? URL.parse(base)
    : null;
  if (!url) throw new TypeError('Invalid API baseURL');
  return url.origin;
}

/** Resolve once. A relative URL would let the borrowed context choose the destination. */
export function absoluteTarget(origin: string, path: string): string {
  if (typeof path !== 'string' || !path.startsWith('/') || /[?#\\\p{Cc}]/u.test(path)) {
    throw new TypeError('Invalid API path');
  }
  // Dot segments can erase malformed escapes or encoded controls during parsing.
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    throw new TypeError('Invalid API path');
  }
  if (decoded.startsWith('//') || /[\\\p{Cc}]/u.test(decoded)) {
    throw new TypeError('Invalid API path');
  }
  const url = URL.parse(path, origin);
  if (!url || url.origin !== origin || /^\/(?:\/|%2f)/i.test(url.pathname)) {
    throw new TypeError('Invalid API path');
  }
  return url.href;
}
