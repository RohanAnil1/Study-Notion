import { NextResponse, type NextRequest } from 'next/server';

/**
 * Sends a Content Security Policy with every page. Only scripts carrying this request's random code may run,
 * plus what they load themselves, which is how YouTube's player gets in. Next.js adds the code to its own scripts.
 */
export function proxy(request: NextRequest) {
  const code = Buffer.from(crypto.randomUUID()).toString('base64');
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${code}' 'strict-dynamic'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'", // the course grid sets widths with style attributes
    "img-src 'self' data:",
    'frame-src https://www.youtube-nocookie.com https://www.youtube.com',
    "form-action 'self' https://accounts.google.com",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

export const config = {
  matcher: [{
    source: '/((?!api|_next/static|_next/image|icon.svg).*)',
    missing: [{ type: 'header', key: 'next-router-prefetch' }, { type: 'header', key: 'purpose', value: 'prefetch' }],
  }],
};
