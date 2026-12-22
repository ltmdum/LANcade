import { describe, it, expect } from 'vitest';
import {
  fixtureDir, get, rawRequest, replyOf, sendRaw, startServer, type RawResponse, type TestServer,
} from '../harness/index.js';

/** The guides' own Content Security Policy: their inline styles, and no scripts. */
const GUIDE_POLICY = [
  "default-src 'none'", "script-src 'none'", "style-src 'unsafe-inline'", "img-src 'self'", "media-src 'self'",
  "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
];

/**
 * Start an offline host with a docs folder laid out like LANcade's, with a page that has to stay private.
 * @returns The server.
 */
function startOfflineHost(): Promise<TestServer> {
  const docs = fixtureDir({
    'games/quickfire.html': '<style>p{}</style><p>Quick Fire</p>',
    'games/screenshots/lobby.jpg': 'jpg',
    'videos/quickfire.mp4': '0123456789',
    'icon.png': 'png',
    'feedback.html': 'needs the internet',
  });
  return startServer({ OFFLINE_HOST: 'true', DOCS_DIR: docs });
}

/**
 * Ask for a path on a new connection, which sends it exactly as given.
 * @param server The server.
 * @param target The path.
 * @param headers Header lines.
 * @returns The response.
 */
function fetchPath(server: TestServer, target: string, headers: string[] = []): Promise<RawResponse> {
  return sendRaw(server, rawRequest(`GET ${target} HTTP/1.1`, headers));
}

describe('local guides', () => {
  it("serves the games' guides, their screenshots and the icon they show from DOCS_DIR on an offline host", async () => {
    const server = await startOfflineHost();

    expect(await get(server, '/docs/games/quickfire.html')).toEqual({ status: 200, body: '<style>p{}</style><p>Quick Fire</p>' });
    expect(await get(server, '/docs/games/screenshots/lobby.jpg')).toEqual({ status: 200, body: 'jpg' });
    expect(await get(server, '/docs/icon.png')).toEqual({ status: 200, body: 'png' });
  });

  it('lets the guides keep their own inline styles, but run no scripts', async () => {
    const server = await startOfflineHost();

    const response = await fetchPath(server, '/docs/games/quickfire.html');

    expect(response.headers['content-security-policy'].split('; ')).toEqual(GUIDE_POLICY);
  });

  it('serves the demo videos in parts, as phones ask for them', async () => {
    const server = await startOfflineHost();

    const response = await fetchPath(server, '/docs/videos/quickfire.mp4', ['Range: bytes=2-5']);

    expect(replyOf(response)).toEqual({ status: 206, body: '2345' });
    expect(response.headers['content-range']).toBe('bytes 2-5/10');
  });

  it('serves nothing else from the docs folder, and answers a missing file itself', async () => {
    const server = await startOfflineHost();

    for (const target of [
      '/docs/feedback.html', '/docs/games/missing.html', '/docs/games/../feedback.html', '/docs/videos/%2e%2e/feedback.html',
    ]) {
      const response = await fetchPath(server, target);
      expect(replyOf(response), target).toEqual({ status: 404, body: 'Not found' });
      expect(response.headers['content-security-policy'].split('; '), target).toEqual(GUIDE_POLICY);
    }
  });
});
