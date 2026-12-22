import { once } from 'node:events';
import net from 'node:net';
import type { Reply } from './http.js';
import { recordPayload } from './payloads.js';
import type { TestServer } from './server.js';
import { WAIT_MS } from './timings.js';

/** The `Host` header `rawRequest` sends. */
export const RAW_HOST = 'lancade';

/** A response read off a raw connection. */
export interface RawResponse {
  status: number;
  /** Each header by its lower-case name. */
  headers: Record<string, string>;
  /** The body, without any chunk framing. */
  body: Buffer;
}

/** A connection that sends bytes exactly as given and reads the responses in order. */
export interface RawConnection {
  /**
   * Send bytes as they are.
   * @param bytes The bytes: requests, or parts of one.
   */
  send(bytes: string | Buffer): void;
  /**
   * Wait for the next whole response. One with a JSON body is checked and its shape recorded,
   * as `get` and `post` do, under the request it answers.
   * @param options `head: true` for the answer to a `HEAD`, which has no body.
   * @returns The response.
   */
  response(options?: { head?: boolean }): Promise<RawResponse>;
  /** Wait until the server closes the connection. */
  closed(): Promise<void>;
}

/** A whole response parsed from the front of the bytes read, and the bytes after it. */
type Parsed = { response: RawResponse; rest: Buffer };

/** A whole body read from the front of the bytes after a response's head, and the bytes after it. */
type Framed = { body: Buffer; rest: Buffer };

/**
 * Write a request's bytes: the request line, `Host: lancade`, the headers given and,
 * with a body, its `Content-Length`.
 * @param line The request line, e.g. `GET /health HTTP/1.1`.
 * @param headers Header lines, e.g. `Content-Type: application/json`.
 * @param body The body, if any.
 * @returns The request's bytes.
 */
export function rawRequest(line: string, headers: string[] = [], body?: string | Buffer): Buffer {
  const length = body === undefined ? [] : [`Content-Length: ${Buffer.byteLength(body)}`];
  const head = [line, `Host: ${RAW_HOST}`, ...headers, ...length, '', ''].join('\r\n');
  return Buffer.concat([Buffer.from(head, 'latin1'), Buffer.from(body ?? '')]);
}

/**
 * Open a connection to a server, to send it bytes that `fetch` can't: pipelined
 * requests, HTTP/1.0, or a head of an exact size.
 * @param server The server.
 * @returns The open connection. It closes when the server stops.
 */
export async function connect(server: TestServer): Promise<RawConnection> {
  const { hostname, port } = new URL(server.base);
  const socket = net.connect(Number(port), hostname);
  /** The method and path of each request sent and not yet answered, oldest first. */
  const unanswered: [method: string, path: string][] = [];
  let unread: Buffer = Buffer.alloc(0);
  let ended = false;
  let wake = () => {};
  socket.on('data', (chunk: Buffer) => {
    unread = Buffer.concat([unread, chunk]);
    wake();
  });
  socket.on('close', () => {
    ended = true;
    wake();
  });
  // A reset ends the connection too; the close event follows.
  socket.on('error', () => {});
  await once(socket, 'connect');

  /**
   * Wait until the bytes read so far hold what a read takes.
   * @param take What to take from them, or null until they hold it.
   * @param what What the read waits for, for its error.
   * @returns What was taken.
   */
  async function waitFor<T>(take: () => T | null, what: string): Promise<T> {
    const deadline = Date.now() + WAIT_MS;
    const unreadText = () => JSON.stringify(unread.toString('latin1'));
    for (;;) {
      const taken = take();
      if (taken !== null) return taken;
      if (ended) throw new Error(`The server closed the connection before ${what}. Unread: ${unreadText()}`);
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`No ${what} within ${WAIT_MS} ms. Unread: ${unreadText()}`)),
          deadline - Date.now());
        wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
  }

  return {
    send: (bytes) => {
      unanswered.push(...requestLines(bytes));
      socket.write(bytes);
    },
    response: async ({ head = false } = {}) => {
      const response = await waitFor(() => {
        const parsed = parseResponse(unread, head, ended);
        if (parsed) unread = parsed.rest;
        return parsed?.response ?? null;
      }, 'a whole response');
      const request = unanswered.shift();
      if (request && !head) recordJsonReply(...request, response);
      return response;
    },
    closed: () => waitFor(() => (ended ? undefined : null), 'it closed'),
  };
}

/**
 * Send bytes on a new connection, read one response, and close it.
 * @param server The server.
 * @param bytes The request's bytes.
 * @returns The response.
 */
export async function sendRaw(server: TestServer, bytes: string | Buffer): Promise<RawResponse> {
  const connection = await connect(server);
  connection.send(bytes);
  return connection.response();
}

/**
 * A raw response as the harness's other helpers answer: its status, and its body
 * as JSON when it is JSON, else as text.
 * @param response The raw response.
 * @returns The status and body.
 */
export function replyOf(response: RawResponse): Reply {
  const text = response.body.toString();
  const json = response.headers['content-type']?.startsWith('application/json');
  return { status: response.status, body: json ? JSON.parse(text) : text };
}

/**
 * The request line of each request that starts in some bytes sent.
 * @param bytes Requests, or parts of one.
 * @returns Each request's method and path, in order.
 */
function requestLines(bytes: string | Buffer): [method: string, path: string][] {
  const text = Buffer.from(bytes).toString('latin1');
  return [...text.matchAll(/(?:^|\r\n)([A-Z]+) (\S+) HTTP\/1\.[01]\r\n/g)].map(([, method, path]) => [method, path]);
}

/**
 * Check a response with a JSON body against the payload table and record its shape.
 * @param method The method of the request it answers.
 * @param path The path of the request it answers.
 * @param response The response.
 */
function recordJsonReply(method: string, path: string, response: RawResponse): void {
  const type = response.headers['content-type']?.split(';')[0].trim();
  if (type === 'application/json') recordPayload(method, path, response.status, type, JSON.parse(response.body.toString()));
}

/**
 * Parse one whole response from the front of the bytes read so far.
 * @param bytes The bytes read and not yet parsed.
 * @param head Whether it answers a `HEAD`, so has no body.
 * @param ended Whether the server has closed the connection, which ends a body with no length.
 * @returns The response and the bytes after it, or null until it has all arrived.
 */
function parseResponse(bytes: Buffer, head: boolean, ended: boolean): Parsed | null {
  const headEnd = bytes.indexOf('\r\n\r\n');
  if (headEnd < 0) return null;
  const [statusLine, ...lines] = bytes.subarray(0, headEnd).toString('latin1').split('\r\n');
  const status = /^HTTP\/1\.[01] (\d{3})(?: |$)/.exec(statusLine);
  if (!status) throw new Error(`Not a status line: ${JSON.stringify(statusLine)}`);
  const headers = Object.fromEntries(lines.map((line) => {
    const colon = line.indexOf(':');
    return [line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim()];
  }));
  const noBody = head || ['204', '304'].includes(status[1]);
  const body = noBody ? { body: Buffer.alloc(0), rest: bytes.subarray(headEnd + 4) }
    : readBody(bytes.subarray(headEnd + 4), headers, ended);
  return body && { response: { status: Number(status[1]), headers, body: body.body }, rest: body.rest };
}

/**
 * Read a body, framed by its length, by chunks, or by the server closing the connection.
 * @param bytes The bytes after the response's head.
 * @param headers The response's headers.
 * @param ended Whether the server has closed the connection.
 * @returns The body and the bytes after it, or null until it has all arrived.
 */
function readBody(bytes: Buffer, headers: Record<string, string>, ended: boolean): Framed | null {
  if (headers['transfer-encoding'] === 'chunked') return readChunks(bytes);
  if (headers['content-length'] === undefined) return ended ? { body: bytes, rest: Buffer.alloc(0) } : null;
  const length = Number(headers['content-length']);
  return bytes.length < length ? null : { body: bytes.subarray(0, length), rest: bytes.subarray(length) };
}

/**
 * Read a chunked body, which ends with an empty chunk and no trailers.
 * @param bytes The bytes after the response's head.
 * @returns The joined chunks and the bytes after the last, or null until it has all arrived.
 */
function readChunks(bytes: Buffer): Framed | null {
  const chunks: Buffer[] = [];
  for (let at = 0; ;) {
    const sizeEnd = bytes.indexOf('\r\n', at);
    if (sizeEnd < 0) return null;
    const size = parseInt(bytes.subarray(at, sizeEnd).toString('latin1'), 16);
    const end = sizeEnd + 2 + size + 2;
    if (bytes.length < end) return null;
    if (size === 0) return { body: Buffer.concat(chunks), rest: bytes.subarray(end) };
    chunks.push(bytes.subarray(sizeEnd + 2, end - 2));
    at = end;
  }
}
