import { describe, it, expect } from 'vitest';
import { gzipSync } from 'node:zlib';
import { rawRequest, replyOf, sendRaw, startServer } from '../harness/index.js';

describe('jsonBody', () => {
  it('refuses a compressed body with 415', async () => {
    const server = await startServer();
    const body = gzipSync(JSON.stringify({ name: 'Ada' }));
    const line = `POST /api/players/join?key=${server.playerKey} HTTP/1.1`;

    const response = await sendRaw(server, rawRequest(line, ['Content-Type: application/json', 'Content-Encoding: gzip'], body));

    expect(replyOf(response)).toEqual({ status: 415, body: { error: 'unsupported_encoding' } });
  });
});
