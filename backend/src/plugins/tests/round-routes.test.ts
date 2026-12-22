import { describe, it, expect, beforeEach } from 'vitest';
import express, { Request, Response } from 'express';
import request from 'supertest';
import { registerRoundRoutes } from '../round-routes.js';
import { createWaitingPlayers } from '../waiting-players.js';
import type { BaseGame } from '../types.js';
import { createPlayerStore, type PlayerStore } from '../../shared/stores/player-store.js';
import { createSessionStore } from '../../shared/stores/session-store.js';
import { plugin as mindMatchPlugin } from '../../mindMatch/plugin.js';

const KEY = 'PLAYERKEY';
const GAME_MASTER = 'GAMEMSTR';

/**
 * Key check used in place of the server's: only `KEY` and `GAME_MASTER` pass.
 * @param req Express request.
 * @param res Express response.
 * @returns True when the request was rejected.
 */
function rejectUnlessPlayer(req: Request, res: Response): boolean {
  if (req.query.key === KEY || req.query.key === GAME_MASTER) return false;
  res.status(401).json({ error: 'unauthorized' });
  return true;
}

/**
 * Game Master check used in place of the server's.
 * @param req Express request.
 * @returns True when the request carries `GAME_MASTER`.
 */
function isGameMaster(req: Request): boolean {
  return req.query.key === GAME_MASTER;
}

/** Each route, with a body that would be valid for a current player. */
const ROUTES: [string, Record<string, unknown>][] = [
  ['/api/round/submit', { word: 'apple' }],
  ['/api/round/finish', { roundId: 1 }],
  ['/api/round/votes', { votes: {} }],
  ['/api/round/action', { action: { type: 'skip' } }],
];

describe('round routes', () => {
  let playerStore: PlayerStore;
  let game: BaseGame | null;
  let app: express.Express;
  let alice: string;
  let charlie: string;

  beforeEach(() => {
    playerStore = createPlayerStore();
    game = mindMatchPlugin.definition.factory({
      clientGraceMs: 0,
      onStateChange: () => {},
      playerStore,
      sessionStore: createSessionStore(),
    });
    [alice, , charlie] = ['Alice', 'Bob', 'Charlie'].map((name) => game!.joinPlayer({ name }).playerId!);
    game.startRound(60_000);
    app = express();
    app.use(express.json());
    registerRoundRoutes(app, { getGame: () => game, playerStore, rejectUnlessPlayer, isGameMaster });
  });

  /**
   * Post to a route with the player key.
   * @param path Route path.
   * @param body Request body.
   * @returns The response.
   */
  function post(path: string, body: Record<string, unknown>) {
    return request(app).post(`${path}?key=${KEY}`).send(body);
  }

  it('lets a current player act', async () => {
    const res = await post('/api/round/submit', { playerId: alice, word: 'apple' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, accepted: true });
  });

  it("passes on the game's refusal, saying why", async () => {
    const res = await post('/api/round/votes', { playerId: alice, decision: 'accept' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ ok: false, reason: 'not_voting' });
  });

  it.each(ROUTES)('refuses an ejected player at %s', async (path, body) => {
    playerStore.removePlayer(charlie);
    const res = await post(path, { ...body, playerId: charlie });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'not_a_player' });
  });

  it.each(ROUTES)('refuses a waiting player at %s', async (path, body) => {
    const waiting = createWaitingPlayers({ playerStore, onChange: () => {} }).join(game!, { name: 'Dave' });
    if (!waiting.ok || !waiting.waiting) throw new Error('Dave should be waiting');
    const res = await post(path, { ...body, playerId: waiting.playerId });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'not_a_player' });
  });

  it('lets the Game Master act without being a player', async () => {
    const res = await request(app).post(`/api/round/finish?key=${GAME_MASTER}`).send({ playerId: '', roundId: 1 });
    expect(res.status).toBe(200);
  });

  it('refuses a request that names no player', async () => {
    const res = await post('/api/round/submit', { word: 'apple' });
    expect(res.status).toBe(403);
  });

  it('refuses a request without a valid key', async () => {
    const res = await request(app).post('/api/round/submit?key=WRONG').send({ playerId: alice, word: 'apple' });
    expect(res.status).toBe(401);
  });

  it('reports when no game is active', async () => {
    game = null;
    const res = await post('/api/round/submit', { playerId: alice, word: 'apple' });
    expect(res.status).toBe(503);
  });
});
