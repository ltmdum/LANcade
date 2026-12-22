import { describe, it, expect, vi } from 'vitest';
import { getState, openEvents, startServer } from '../harness/index.js';

/** How many event streams one device may hold open. */
const STREAMS_PER_DEVICE = 5;

/**
 * Read a stream's body as far as the end of its first event.
 * @param body The stream's body. Reading stops there, which closes the stream.
 * @returns The text read.
 */
async function readFirstEvent(body: ReadableStream<Uint8Array>): Promise<string> {
  const decoder = new TextDecoder();
  let text = '';
  for await (const chunk of body) {
    text += decoder.decode(chunk, { stream: true });
    if (/^\s*event: [^]*?\n\n/.test(text)) break;
  }
  return text;
}

describe('event stream', () => {
  it('opens with its headers, a newline and the state', async () => {
    const server = await startServer();

    const response = await fetch(`${server.base}/api/events?key=${server.playerKey}`);
    const text = await readFirstEvent(response.body!);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/^text\/event-stream/);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-accel-buffering')).toBe('no');
    const event = /^\nevent: state\ndata: (.*)\n\n/.exec(text);
    expect(event, JSON.stringify(text)).not.toBeNull();
    expect(JSON.parse(event![1])).toEqual(await getState(server));
  });

  it("frees a device's slot when one of its streams closes", async () => {
    const server = await startServer();
    const streams = await Promise.all(Array.from({ length: STREAMS_PER_DEVICE }, () => openEvents(server)));
    await expect(openEvents(server)).rejects.toThrow('GET /api/events answered 429');

    streams[0].close();

    // The server hears the close a moment later.
    await vi.waitFor(() => openEvents(server), { timeout: 2000, interval: 50 });
  });
});
