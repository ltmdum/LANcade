import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import {
  connect, get, rawRequest, replyOf, sendRaw, startServer, type RawResponse, type TestServer,
} from '../harness/index.js';

/** The folder served as both the built frontend and the guides. */
const STATIC_DIR = fileURLToPath(new URL('../fixtures/static/', import.meta.url));

/** A demo video of ten bytes, `0123456789`. */
const VIDEO = '/docs/videos/quickfire.mp4';

/** A file of each kind served: where it is served, its file in the folder and its content type. */
const KINDS = [
  { extension: 'html', path: '/', file: 'index.html', type: 'text/html;charset=utf-8' },
  { extension: 'js', path: '/assets/app.js', file: 'assets/app.js', type: 'application/javascript;charset=utf-8' },
  { extension: 'css', path: '/assets/app.css', file: 'assets/app.css', type: 'text/css;charset=utf-8' },
  { extension: 'svg', path: '/assets/logo.svg', file: 'assets/logo.svg', type: 'image/svg+xml' },
  { extension: 'png', path: '/favicon.png', file: 'favicon.png', type: 'image/png' },
  { extension: 'webp', path: '/docs/games/lobby.webp', file: 'games/lobby.webp', type: 'image/webp' },
  { extension: 'jpg', path: '/docs/videos/quickfire.jpg', file: 'videos/quickfire.jpg', type: 'image/jpeg' },
  { extension: 'mp4', path: VIDEO, file: 'videos/quickfire.mp4', type: 'video/mp4' },
];

/**
 * Start a server on an offline host that serves the folder as the built frontend and the guides.
 * @returns The server.
 */
function startFileServer(): Promise<TestServer> {
  return startServer({ STATIC_DIR, DOCS_DIR: STATIC_DIR, OFFLINE_HOST: 'true' });
}

/**
 * Ask for a path on a new connection.
 * @param server The server.
 * @param target The path.
 * @param headers Header lines, e.g. `Range: bytes=2-5`.
 * @returns The response.
 */
function fetchPath(server: TestServer, target: string, headers: string[] = []): Promise<RawResponse> {
  return sendRaw(server, rawRequest(`GET ${target} HTTP/1.1`, headers));
}

describe('files', () => {
  it.each(KINDS.map((kind) => [kind.extension, kind] as const))(
    'serves a .%s file with its content type, length, ETag, Last-Modified and Accept-Ranges',
    async (_extension, { path: target, file, type }) => {
      const server = await startFileServer();
      const stored = path.join(STATIC_DIR, file);

      const response = await fetchPath(server, target);

      expect(response.status).toBe(200);
      expect(response.body.equals(fs.readFileSync(stored))).toBe(true);
      // How the charset is spelled is outside the contract.
      expect(response.headers['content-type'].toLowerCase().replace(/\s/g, '')).toBe(type);
      expect(response.headers).toMatchObject({
        'content-length': String(fs.statSync(stored).size),
        etag: expect.stringMatching(/^(W\/)?"[^"]+"$/),
        'last-modified': fs.statSync(stored).mtime.toUTCString(),
        'accept-ranges': 'bytes',
      });
    });

  it('answers a matching If-None-Match or an If-Modified-Since at its time with 304, and another ETag with 200', async () => {
    const server = await startFileServer();
    const { etag, 'last-modified': lastModified } = (await fetchPath(server, '/assets/app.js')).headers;

    const status = async (header: string) => (await fetchPath(server, '/assets/app.js', [header])).status;

    expect(await status(`If-None-Match: ${etag}`)).toBe(304);
    expect(await status('If-None-Match: "another"')).toBe(200);
    expect(await status(`If-Modified-Since: ${lastModified}`)).toBe(304);
  });

  it('answers a single, open-ended or suffix range with 206 and that part', async () => {
    const server = await startFileServer();

    for (const [range, part, body] of [['2-5', '2-5', '2345'], ['7-', '7-9', '789'], ['-3', '7-9', '789']]) {
      const response = await fetchPath(server, VIDEO, [`Range: bytes=${range}`]);
      expect(replyOf(response), range).toEqual({ status: 206, body });
      expect(response.headers['content-range'], range).toBe(`bytes ${part}/10`);
    }
  });

  it('answers several ranges, or a unit other than bytes, with the whole file', async () => {
    const server = await startFileServer();

    for (const range of ['bytes=0-1,4-5', 'items=2-5']) {
      const response = await fetchPath(server, VIDEO, [`Range: ${range}`]);
      expect(replyOf(response), range).toEqual({ status: 200, body: '0123456789' });
    }
  });

  it("answers a range past the end of any file with 416 and the file's size", async () => {
    const server = await startFileServer();
    const files = [
      ['/', 'index.html'], ['/favicon.png', 'favicon.png'], ['/assets/app.js', 'assets/app.js'],
      [VIDEO, 'videos/quickfire.mp4'], ['/docs/icon.png', 'icon.png'],
    ];

    for (const [target, file] of files) {
      const response = await fetchPath(server, target, ['Range: bytes=1000-']);
      expect(replyOf(response), target).toEqual({ status: 416, body: { error: 'range_not_satisfiable' } });
      expect(response.headers['content-range'], target).toBe(`bytes */${fs.statSync(path.join(STATIC_DIR, file)).size}`);
    }
  });

  it('answers a range with If-Range and the current ETag with 206, and with a stale one with the whole file', async () => {
    const server = await startFileServer();
    const { etag } = (await fetchPath(server, VIDEO)).headers;

    const current = await fetchPath(server, VIDEO, ['Range: bytes=2-5', `If-Range: ${etag}`]);
    const stale = await fetchPath(server, VIDEO, ['Range: bytes=2-5', 'If-Range: "stale"']);

    expect(replyOf(current)).toEqual({ status: 206, body: '2345' });
    expect(replyOf(stale)).toEqual({ status: 200, body: '0123456789' });
  });

  it("answers HEAD with a GET's headers and no body", async () => {
    const server = await startFileServer();
    const connection = await connect(server);
    const fileHeaders = ({ headers }: RawResponse) => [
      headers['content-type'], headers['content-length'], headers.etag, headers['last-modified'], headers['accept-ranges'],
    ];

    // A body after the HEAD's headers would be read as the next response.
    connection.send(Buffer.concat([rawRequest('HEAD /assets/app.js HTTP/1.1'), rawRequest('GET /assets/app.js HTTP/1.1')]));
    const head = await connection.response({ head: true });
    const whole = await connection.response();

    expect(head.status).toBe(200);
    expect(whole.status).toBe(200);
    expect(fileHeaders(head)).toEqual(fileHeaders(whole));
  });

  it('answers a path that leaves its folder, or names a dotfile, with 404', async () => {
    const server = await startFileServer();

    for (const target of [
      '/assets/../index.html', '/assets/%2e%2e/index.html', '/assets/..%2findex.html', '/assets/app.js%00',
      '/assets/.hidden.js',
    ]) {
      expect(replyOf(await fetchPath(server, target)), target).toEqual({ status: 404, body: 'Not found' });
    }
  });

  it('answers a folder, with or without a slash, as a missing file', async () => {
    const server = await startFileServer();

    // The guides' folder holds an index.html, which is never served for it.
    for (const target of ['/assets', '/assets/', '/docs/games', '/docs/games/']) {
      expect(replyOf(await fetchPath(server, target)), target).toEqual({ status: 404, body: 'Not found' });
    }
  });

  it('answers a missing file under /docs with its own 404, and under /assets with the 404 that counts as a bad URL', async () => {
    const server = await startFileServer();
    const tenTimes = async (target: string) => {
      for (let i = 0; i < 10; i++) expect(await get(server, target), target).toEqual({ status: 404, body: 'Not found' });
    };

    await tenTimes('/docs/games/missing.html');
    await tenTimes('/assets/missing.js');

    expect(await get(server, '/assets/missing.js')).toEqual({ status: 429, body: { error: 'too_many_attempts' } });
  });
});
