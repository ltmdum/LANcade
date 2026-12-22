import { describe, it, expect } from 'vitest';
import { get, openEvents, startServer, type EventStream, type TestServer } from '../harness/index.js';

/**
 * Open an event stream as soon as the server has a slot for it. A stream a page closed
 * frees its slot once the server sees the connection close, a moment later.
 * @param server The server.
 * @returns The open stream.
 */
async function openOnceFree(server: TestServer): Promise<EventStream> {
  const deadline = Date.now() + 2000;
  for (;;) {
    try {
      return await openEvents(server);
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }
}

describe('event-stream caps', () => {
  it('lets a device keep 5 event streams open, and refuses it another until one closes', async () => {
    const server = await startServer();
    const streams: EventStream[] = [];
    for (let i = 0; i < 5; i++) streams.push(await openEvents(server));

    const sixth = await get(server, `/api/events?key=${server.playerKey}`);
    expect(sixth).toEqual({ status: 429, body: { error: 'too_many_connections' } });

    streams[0].close();
    await openOnceFree(server);
  });
});
