import { describe, it, expect } from 'vitest';
import { once } from 'node:events';
import net from 'node:net';
import { connect, rawRequest, sendRaw, startServer, type TestServer } from '../index.js';

describe('the raw-bytes helper', () => {
  it('reads responses framed by chunks, by length and by the server closing', async () => {
    const replies = [
      'HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n3\r\nabc\r\n2\r\nde\r\n0\r\n\r\n',
      'HTTP/1.1 404 Not Found\r\nContent-Length: 2\r\n\r\nno',
      'HTTP/1.0 200 OK\r\n\r\nto the end',
    ];
    const canned = net.createServer((socket) => socket.end(replies.join('')));
    canned.listen(0, '127.0.0.1');
    await once(canned, 'listening');
    const { port } = canned.address() as net.AddressInfo;
    const server: TestServer = { base: `http://127.0.0.1:${port}`, playerKey: '', gameMasterKey: '', stderr: () => '' };

    const connection = await connect(server);
    const read = [await connection.response(), await connection.response(), await connection.response()];
    canned.close();

    expect(read.map(({ status, body }) => [status, body.toString()])).toEqual([
      [200, 'abcde'], [404, 'no'], [200, 'to the end'],
    ]);
  });

  it('checks a JSON reply against the payload table, as get and post do', async () => {
    const server = await startServer();

    await expect(sendRaw(server, rawRequest('GET /api/unmapped HTTP/1.1'))).rejects.toThrow('No payload type for GET /api/unmapped 404');
  });
});
