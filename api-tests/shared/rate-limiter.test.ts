import { describe, it, expect } from 'vitest';
import { get, moveClock, startServer, type Reply, type TestServer } from '../harness/index.js';
import { readReply } from '../harness/http.js';

/**
 * Send wrong keys, each refused as unauthorized.
 * @param server The server.
 * @param count How many to send.
 */
async function sendWrongKeys(server: TestServer, count: number): Promise<void> {
  for (let i = 0; i < count; i++) expect((await get(server, '/api/state?key=WRONG')).status).toBe(401);
}

/**
 * Ask for the state with the right key, and read how long a refused device must wait.
 * @param server The server.
 * @returns The reply, and its `Retry-After` header.
 */
async function askWithRightKey(server: TestServer): Promise<Reply & { retryAfter: string | null }> {
  const path = `/api/state?key=${server.playerKey}`;
  const response = await fetch(`${server.base}${path}`);
  const retryAfter = response.headers.get('retry-after');
  return { ...(await readReply('GET', path, response)), retryAfter };
}

describe('rate limiter', () => {
  it('refuses a device for 60 s from its 10th wrong key, then counts its wrong keys afresh', async () => {
    const server = await startServer();
    await sendWrongKeys(server, 9);
    expect((await askWithRightKey(server)).status).toBe(200);
    await sendWrongKeys(server, 1);

    const refused = { status: 429, body: { error: 'too_many_attempts' } };
    expect(await askWithRightKey(server)).toEqual({ ...refused, retryAfter: '60' });
    await moveClock(server, 59_000);
    expect(await askWithRightKey(server)).toEqual({ ...refused, retryAfter: '1' });
    await moveClock(server, 1_000);
    expect(await askWithRightKey(server)).toMatchObject({ status: 200, retryAfter: null });

    await sendWrongKeys(server, 9);
    expect((await askWithRightKey(server)).status).toBe(200);
    await sendWrongKeys(server, 1);
    expect(await askWithRightKey(server)).toMatchObject(refused);
  });
});
