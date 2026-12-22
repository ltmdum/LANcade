import { describe, it, expect } from 'vitest';
import { rawRequest, sendRaw, startServer, type TestServer } from '../harness/index.js';

/** Where the games' videos and their stills are hosted, on the LANcade website. */
const VIDEO_HOST = 'https://ltmdum.github.io';

/**
 * The Content Security Policy's directives, in order.
 * @param images Where images may come from.
 * @param media Where videos may come from.
 * @returns The directives.
 */
function policy(images: string, media: string): string[] {
  return [
    "default-src 'self'", "script-src 'self'", "style-src 'self'", `img-src ${images}`, `media-src ${media}`,
    "connect-src 'self'", "font-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'",
    "frame-ancestors 'none'",
  ];
}

/**
 * The headers of the server's answer to a path.
 * @param server The server.
 * @param target The path.
 * @returns The headers, by lower-case name.
 */
async function headersOf(server: TestServer, target: string): Promise<Record<string, string>> {
  return (await sendRaw(server, rawRequest(`GET ${target} HTTP/1.1`))).headers;
}

describe('security headers', () => {
  it('sets the security headers on every reply, with no HSTS over HTTP', async () => {
    const server = await startServer();

    for (const target of ['/health', '/nope']) {
      const headers = await headersOf(server, target);
      expect(headers, target).toMatchObject({
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'DENY',
        'x-xss-protection': '0',
        'referrer-policy': 'no-referrer',
      });
      expect(headers['strict-transport-security'], target).toBeUndefined();
    }
  });

  it('lets pages load only from the server itself, and videos and their stills also from the LANcade website', async () => {
    const server = await startServer();

    const directives = (await headersOf(server, '/health'))['content-security-policy'].split('; ');

    expect(directives).toEqual(policy(`'self' data: ${VIDEO_HOST}`, `'self' ${VIDEO_HOST}`));
  });

  it('on an offline host, loads videos and stills only from the server itself', async () => {
    const server = await startServer({ OFFLINE_HOST: 'true' });

    const directives = (await headersOf(server, '/health'))['content-security-policy'].split('; ');

    expect(directives).toEqual(policy("'self' data:", "'self'"));
  });
});
