import { describe, it, expect, beforeEach } from 'vitest';
import express, { Request, Response } from 'express';
import request from 'supertest';
import { createSessionStore, SessionStore } from '../stores/session-store.js';
import { registerWordReuseRoutes, WORD_REUSE_KEY } from '../routes/word-reuse.js';

const GAME_MASTER = 'GAMEMSTR';

/**
 * Game Master check used in place of the server's key check: only `GAME_MASTER` passes.
 * @param req Express request.
 * @param res Express response.
 * @returns True when the request was rejected.
 */
function rejectUnlessGameMaster(req: Request, res: Response): boolean {
  const key = typeof req.query.key === 'string' ? req.query.key : req.body?.key;
  if (key === GAME_MASTER) return false;
  res.status(401).json({ error: 'unauthorized' });
  return true;
}

describe('word reuse routes', () => {
  let store: SessionStore;
  let app: express.Express;

  beforeEach(() => {
    store = createSessionStore();
    app = express();
    app.use(express.json());
    registerWordReuseRoutes(app, { sessionStore: store, rejectUnlessGameMaster });
  });

  it('reports reuse enabled by default', async () => {
    const res = await request(app).get(`/api/game-master/word-reuse?key=${GAME_MASTER}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ enabled: true });
  });

  it('reports the stored value', async () => {
    store.set(WORD_REUSE_KEY, false);
    const res = await request(app).get(`/api/game-master/word-reuse?key=${GAME_MASTER}`);
    expect(res.body).toEqual({ enabled: false });
  });

  it('stores a boolean sent by the Game Master', async () => {
    const res = await request(app)
      .put('/api/game-master/word-reuse')
      .send({ key: GAME_MASTER, enabled: false });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, enabled: false });
    expect(store.get(WORD_REUSE_KEY)).toBe(false);
  });

  it.each([
    ['a string', 'false'],
    ['a number', 0],
    ['an object', { x: null }],
    ['null', null],
  ])('rejects %s and leaves the stored value alone', async (_label, enabled) => {
    store.set(WORD_REUSE_KEY, true);
    const res = await request(app)
      .put('/api/game-master/word-reuse')
      .send({ key: GAME_MASTER, enabled });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_value' });
    expect(store.get(WORD_REUSE_KEY)).toBe(true);
  });

  it('refuses reads without the Game Master key', async () => {
    const res = await request(app).get('/api/game-master/word-reuse?key=PLAYER');
    expect(res.status).toBe(401);
  });

  it('refuses writes without the Game Master key', async () => {
    const res = await request(app)
      .put('/api/game-master/word-reuse')
      .send({ key: 'PLAYER', enabled: false });
    expect(res.status).toBe(401);
    expect(store.get(WORD_REUSE_KEY)).toBeUndefined();
  });
});
