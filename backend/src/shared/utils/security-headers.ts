import type { Request, Response, NextFunction, RequestHandler } from 'express';

/** Where the games' videos are hosted, on the LANcade website (so they stay out of the app). */
const VIDEO_HOST = 'https://ltmdum.github.io';

/**
 * Content Security Policy for every response. Pages may only load scripts,
 * styles, fonts and data from the LANcade server itself; images may also be
 * inlined `data:` URIs (Vite inlines small assets). The games' videos, and the stills
 * shown before they play, may also come from the LANcade website. No plugins, no framing, no `<base>` rewriting,
 * and forms may only submit back to the server.
 *
 * On a beacon there is no internet, so videos and stills come only from
 * the server itself.
 * @param offline Whether the server runs on a beacon, with no internet.
 * @returns The policy.
 */
export function contentSecurityPolicy(offline = false): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    offline ? "img-src 'self' data:" : `img-src 'self' data: ${VIDEO_HOST}`,
    offline ? "media-src 'self'" : `media-src 'self' ${VIDEO_HOST}`,
    "connect-src 'self'",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/** The policy outside beacon mode. */
export const CONTENT_SECURITY_POLICY = contentSecurityPolicy();

/**
 * Build middleware that sets the server's security headers on every response.
 * @param httpsRequired Whether the server runs over HTTPS (adds HSTS).
 * @param offline Whether the server runs on a beacon, with no internet.
 * @returns Express middleware.
 */
export function securityHeaders(httpsRequired: boolean, offline = false): RequestHandler {
  const policy = contentSecurityPolicy(offline);
  return (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Content-Security-Policy', policy);
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '0');
    if (httpsRequired) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  };
}
