import type { Request, Response, NextFunction, RequestHandler } from 'express';

/**
 * Content Security Policy for every response. Pages may only load scripts,
 * styles, fonts and data from the LANcade server itself; images may also be
 * inlined `data:` URIs (Vite inlines small assets). The games' videos may also
 * come from the LANcade website, where they're hosted (so they stay out of the
 * app). No plugins, no framing, no `<base>` rewriting, and forms may only
 * submit back to the server.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "media-src 'self' https://ltmdum.github.io",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/**
 * Build middleware that sets the server's security headers on every response.
 * @param httpsRequired Whether the server runs over HTTPS (adds HSTS).
 * @returns Express middleware.
 */
export function securityHeaders(httpsRequired: boolean): RequestHandler {
  return (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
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
