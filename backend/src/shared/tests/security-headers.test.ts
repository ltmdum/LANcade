import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { securityHeaders, CONTENT_SECURITY_POLICY } from '../utils/security-headers.js';

/**
 * Create a minimal Express app using the server's security headers middleware.
 * @param httpsRequired Whether the server requires HTTPS.
 * @returns Express app with a single /test route.
 */
function createAppWithHeaders(httpsRequired = false) {
  const app = express();
  app.use(securityHeaders(httpsRequired));
  app.get('/test', (_req, res) => res.json({ ok: true }));
  return app;
}

describe('security headers', () => {
  it('sets X-Content-Type-Options on responses', async () => {
    const res = await request(createAppWithHeaders()).get('/test');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('sets X-Frame-Options on responses', async () => {
    const res = await request(createAppWithHeaders()).get('/test');
    expect(res.headers['x-frame-options']).toBe('DENY');
  });

  it('sets X-XSS-Protection on responses', async () => {
    const res = await request(createAppWithHeaders()).get('/test');
    expect(res.headers['x-xss-protection']).toBe('0');
  });

  it('does not set HSTS when HTTPS is not required', async () => {
    const res = await request(createAppWithHeaders(false)).get('/test');
    expect(res.headers['strict-transport-security']).toBeUndefined();
  });

  it('sets HSTS when HTTPS is required', async () => {
    const res = await request(createAppWithHeaders(true)).get('/test');
    expect(res.headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
  });

  it("lets pages show the games' videos and their stills from the LANcade website, and from nowhere else", async () => {
    const res = await request(createAppWithHeaders()).get('/test');
    const csp: string = res.headers['content-security-policy'];
    expect(csp.split('; ')).toContain("media-src 'self' https://ltmdum.github.io");
    expect(csp.split('; ')).toContain("img-src 'self' data: https://ltmdum.github.io");
  });

  it('sets a Content-Security-Policy that only allows the server itself', async () => {
    const res = await request(createAppWithHeaders()).get('/test');
    const csp = res.headers['content-security-policy'];
    expect(csp).toBe(CONTENT_SECURITY_POLICY);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');
  });

  it('on a beacon, with no internet, loads videos and stills only from the server itself', async () => {
    const app = express();
    app.use(securityHeaders(false, true));
    app.get('/test', (_req, res) => res.json({ ok: true }));
    const directives: string[] = (await request(app).get('/test')).headers['content-security-policy'].split('; ');
    expect(directives).toContain("media-src 'self'");
    expect(directives).toContain("img-src 'self' data:");
    expect(directives).toContain("connect-src 'self'");
    expect(directives).toContain("script-src 'self'");
  });

  it('sets Referrer-Policy to no-referrer', async () => {
    const res = await request(createAppWithHeaders()).get('/test');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
  });
});
