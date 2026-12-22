import { describe, it, expect } from 'vitest';
import type { MindMatchState } from '@lancade/shared';
import { gameMaster, join, post, startGame, startServer, type TestServer } from '../harness/index.js';

/** Each round route, with a body that would be valid for a current player. */
const ROUTES: [string, object][] = [
  ['/api/round/submit', { word: 'apple' }],
  ['/api/round/finish', { roundId: 1 }],
  ['/api/round/votes', { votes: {} }],
  ['/api/round/action', { action: { type: 'skip' } }],
];

/**
 * Start a round of Mind Match for Ada, Bo and Cy.
 * @returns The server, Ada's player ID and the round's ID.
 */
async function startMindMatch(): Promise<{ server: TestServer; ada: string; roundId: number }> {
  const server = await startServer();
  const ada = (await join(server, 'Ada')).playerId;
  await join(server, 'Bo');
  await join(server, 'Cy');
  const state = await startGame(server, 'mindmatch') as MindMatchState;
  return { server, ada, roundId: state.round.id };
}

describe('round routes', () => {
  it('lets a current player act', async () => {
    const { server, ada } = await startMindMatch();

    const reply = await post(server, `/api/round/submit?key=${server.playerKey}`, { playerId: ada, word: 'apple' });

    expect(reply).toMatchObject({ status: 200, body: { ok: true, accepted: true } });
  });

  it("passes on the game's refusal, saying why", async () => {
    const { server, ada } = await startMindMatch();

    const reply = await post(server, `/api/round/votes?key=${server.playerKey}`, { playerId: ada, decision: 'accept' });

    expect(reply).toEqual({ status: 400, body: { ok: false, reason: 'not_voting' } });
  });

  it('refuses ejected and waiting players at every round route', async () => {
    const server = await startServer();
    for (const name of ['Ada', 'Bo', 'Cy']) await join(server, name);
    const ejected = (await join(server, 'Di')).playerId;
    expect((await gameMaster(server, 'eject', { playerId: ejected })).status).toBe(200);
    await startGame(server, 'mindmatch');
    const waiting = await join(server, 'Ed');
    expect(waiting.waiting).toBe(true);

    for (const [path, body] of ROUTES) {
      for (const playerId of [ejected, waiting.playerId]) {
        const reply = await post(server, `${path}?key=${server.playerKey}`, { ...body, playerId });
        expect(reply, path).toEqual({ status: 403, body: { error: 'not_a_player' } });
      }
    }
  });

  it('lets the Game Master act without being a player', async () => {
    const { server, roundId } = await startMindMatch();

    const reply = await post(server, `/api/round/finish?key=${server.gameMasterKey}`, { playerId: '', roundId });

    expect(reply.status).toBe(200);
  });

  it('refuses a request that names no player, or has no valid key', async () => {
    const { server, ada } = await startMindMatch();

    expect((await post(server, `/api/round/submit?key=${server.playerKey}`, { word: 'apple' })).status).toBe(403);
    expect((await post(server, '/api/round/submit?key=WRONG', { playerId: ada, word: 'apple' })).status).toBe(401);
  });
});
