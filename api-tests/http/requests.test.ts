import { describe, it, expect } from 'vitest';
import {
  connect, fixtureDir, get, post, rawRequest, RAW_HOST, replyOf, sendRaw, startServer,
  type RawResponse, type TestServer,
} from '../harness/index.js';

/** The largest JSON body the server reads: 10 KB. */
const BODY_LIMIT = 10 * 1024;

/** What Node counts of a request's head may not reach 16 KB. */
const HEAD_LIMIT = 16 * 1024;

/** The headers every reply carries for the browser's safety. */
const SECURITY_HEADERS = [
  'content-security-policy', 'referrer-policy', 'x-content-type-options', 'x-frame-options', 'x-xss-protection',
];

/**
 * A request to join as a player, with the key in the query and the body as given.
 * @param server The server.
 * @param contentType The body's `Content-Type`.
 * @param body The body.
 * @param headers Other header lines.
 * @returns The request's bytes.
 */
function joinRequest(server: TestServer, contentType: string, body: string, headers: string[] = []): Buffer {
  const line = `POST /api/players/join?key=${server.playerKey} HTTP/1.1`;
  return rawRequest(line, [`Content-Type: ${contentType}`, ...headers], body);
}

/**
 * A `GET` of `/health` whose head Node counts as exactly so many bytes: the target,
 * and each header's name and value, padded by an `X-Pad` header. Node leaves out
 * the method, the version, colons, line ends and the space before a value.
 * @param counted The bytes Node counts.
 * @returns The request's bytes.
 */
function headCounted(counted: number): Buffer {
  const fixed = '/health'.length + 'Host'.length + RAW_HOST.length + 'X-Pad'.length;
  return rawRequest('GET /health HTTP/1.1', [`X-Pad: ${'a'.repeat(counted - fixed)}`]);
}

/**
 * Frame a body's parts as chunks, ending with the empty chunk.
 * @param parts The parts.
 * @returns The chunked body.
 */
function chunked(...parts: string[]): string {
  return `${parts.map((part) => `${Buffer.byteLength(part).toString(16)}\r\n${part}\r\n`).join('')}0\r\n\r\n`;
}

describe('requests', () => {
  it('matches a route in any case, with or without one trailing slash', async () => {
    const server = await startServer();

    for (const path of ['/HEALTH', '/Health/']) {
      const reply = replyOf(await sendRaw(server, rawRequest(`GET ${path} HTTP/1.1`)));
      expect(reply, path).toEqual({ status: 200, body: { ok: true } });
    }
  });

  it('answers HEAD on a JSON route with its headers and no body', async () => {
    const server = await startServer();
    const connection = await connect(server);

    // A body after the HEAD's headers would be read as the next response.
    connection.send(Buffer.concat([rawRequest('HEAD /health HTTP/1.1'), rawRequest('GET /health HTTP/1.1')]));

    const head = await connection.response({ head: true });
    expect(head.status).toBe(200);
    expect(head.headers).toMatchObject({
      'content-type': expect.stringMatching(/^application\/json/),
      'content-length': String('{"ok":true}'.length),
    });
    expect(replyOf(await connection.response())).toEqual({ status: 200, body: { ok: true } });
  });

  it('answers a wrong method on an API route with the JSON 404', async () => {
    const server = await startServer();
    const reply = await post(server, `/api/state?key=${server.playerKey}`);

    expect(reply).toEqual({ status: 404, body: { error: 'not_found' } });
  });

  it('reads a chunked body', async () => {
    const server = await startServer();
    const line = `POST /api/players/join?key=${server.playerKey} HTTP/1.1`;

    const head = rawRequest(line, ['Content-Type: application/json', 'Transfer-Encoding: chunked']);
    const reply = replyOf(await sendRaw(server, Buffer.concat([head, Buffer.from(chunked('{"na', 'me":"Ada"}'))])));

    expect(reply).toMatchObject({ status: 200, body: { name: 'Ada' } });
  });

  it('answers requests on one connection in order, sent one at a time or together', async () => {
    const server = await startServer();
    const connection = await connect(server);

    connection.send(rawRequest('GET /health HTTP/1.1'));
    expect(replyOf(await connection.response())).toEqual({ status: 200, body: { ok: true } });
    connection.send(Buffer.concat([rawRequest('GET /api/nope HTTP/1.1'), rawRequest('GET /health HTTP/1.1')]));

    expect(replyOf(await connection.response())).toEqual({ status: 404, body: { error: 'not_found' } });
    expect(replyOf(await connection.response())).toEqual({ status: 200, body: { ok: true } });
  });

  it('closes the connection after answering an HTTP/1.0 request', async () => {
    const server = await startServer();
    const connection = await connect(server);

    connection.send(rawRequest('GET /health HTTP/1.0'));

    expect(await connection.response()).toMatchObject({ status: 200, headers: { connection: 'close' } });
    await connection.closed();
  });

  it('treats a repeated or bracketed key as no key', async () => {
    const server = await startServer();
    const key = server.playerKey;

    for (const query of [`key=${key}&key=${key}`, `key[]=${key}`, `key[a]=${key}`]) {
      expect((await get(server, `/api/state?${query}`)).status, query).toBe(401);
    }
  });

  it('reads a body as JSON only when it is sent as JSON, with any parameters', async () => {
    const server = await startServer();
    const body = JSON.stringify({ name: 'Ada' });

    // Read as no body, it has no name.
    const asText = replyOf(await sendRaw(server, joinRequest(server, 'text/plain', body)));
    const asJson = replyOf(await sendRaw(server, joinRequest(server, 'application/json; charset=utf-8', body)));

    expect(asText).toEqual({ status: 400, body: { error: 'name_invalid_type' } });
    expect(asJson).toMatchObject({ status: 200, body: { name: 'Ada' } });
  });

  it('refuses malformed JSON, and JSON that is not an object or array, with 400', async () => {
    const server = await startServer();

    for (const body of ['{"name":', '"Ada"']) {
      const reply = replyOf(await sendRaw(server, joinRequest(server, 'application/json', body)));
      expect(reply, body).toEqual({ status: 400, body: { error: 'invalid_json' } });
    }
  });

  it('reads a body of exactly 10 KB, and refuses one byte more with 413', async () => {
    const server = await startServer();
    const start = '{"name":"Ada","pad":"';
    const body = (length: number) => `${start}${'a'.repeat(length - start.length - '"}'.length)}"}`;

    const atLimit = replyOf(await sendRaw(server, joinRequest(server, 'application/json', body(BODY_LIMIT))));
    const overLimit = replyOf(await sendRaw(server, joinRequest(server, 'application/json', body(BODY_LIMIT + 1))));

    expect(atLimit).toMatchObject({ status: 200, body: { name: 'Ada' } });
    expect(overLimit).toEqual({ status: 413, body: { error: 'body_too_large' } });
  });

  it('answers a body it refuses with the security headers', async () => {
    const server = await startServer();
    const security = (response: RawResponse) => SECURITY_HEADERS.map((name) => response.headers[name]);
    const expected = security(await sendRaw(server, rawRequest('GET /health HTTP/1.1')));
    const refused = [
      joinRequest(server, 'application/json', '{"name":'),
      joinRequest(server, 'application/json', 'a'.repeat(BODY_LIMIT + 1)),
      joinRequest(server, 'application/json', '{}', ['Content-Encoding: gzip']),
    ];

    expect(expected).not.toContain(undefined);
    for (const request of refused) {
      const response = await sendRaw(server, request);
      expect(security(response), String(response.status)).toEqual(expected);
    }
  });

  // The decision (LANcade#29) says a head of exactly 16 KB is read, but Node refuses one
  // that reaches its limit, so the largest it reads is one byte under.
  it('reads a head Node counts as one byte under 16 KB, and at 16 KB answers 431 and closes', async () => {
    const server = await startServer();
    const connection = await connect(server);

    expect((await sendRaw(server, headCounted(HEAD_LIMIT - 1))).status).toBe(200);
    connection.send(headCounted(HEAD_LIMIT));

    expect((await connection.response()).status).toBe(431);
    await connection.closed();
  });

  it('answers JSON and text with no ETag, and files with one', async () => {
    const server = await startServer({ STATIC_DIR: fixtureDir({ 'index.html': '<p>LANcade</p>' }) });

    const etag = async (path: string) => (await sendRaw(server, rawRequest(`GET ${path} HTTP/1.1`))).headers.etag;

    expect(await etag('/health')).toBeUndefined();
    expect(await etag('/nope')).toBeUndefined();
    expect(await etag('/')).toEqual(expect.any(String));
  });
});
