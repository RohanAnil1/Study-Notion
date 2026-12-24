/** Save a small display preference for a year. The server reads it to draw the page right first time. */
export function remember(name: 'theme' | 'sitting' | 'tz', value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
}
