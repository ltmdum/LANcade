import { describe, it, expect, beforeEach } from 'vitest';
import express, { Request, Response } from 'express';
import request from 'supertest';
import { registerHeartbeatRoute } from '../heartbeat-route.js';

const KEY = 'PLAYERKEY';
const GAME_MASTER = 'GAMEMSTR';

/**
 * Key check used in place of the server's: only `KEY` passes.
 * @param req Express request.
 * @param res Express response.
 * @returns True when the request was rejected.
 */
function rejectUnlessPlayer(req: Request, res: Response): boolean {
  if (req.query.key === KEY || req.query.key === GAME_MASTER) return false;
  res.status(401).json({ error: 'unauthorized' });
  return true;
}

describe('heartbeat route', () => {
  let heartbeats: string[];
  let gameMasterPages: [string, string | undefined][];
  let gameMasterChanges: number;
  let devices: number;
  let changesGameMaster: boolean;
  let app: express.Express;

  beforeEach(() => {
    heartbeats = [];
    gameMasterPages = [];
    gameMasterChanges = 0;
    devices = 0;
    changesGameMaster = false;
    app = express();
    app.use(express.json());
    registerHeartbeatRoute(app, {
      presence: { heartbeat: (id) => heartbeats.push(id) },
      gameMasterRole: {
        heartbeat: (page, playerId) => {
          gameMasterPages.push([page, playerId]);
          return changesGameMaster;
        },
      },
      onGameMasterChange: () => { gameMasterChanges += 1; },
      emptySessionReset: { heartbeat: () => { devices += 1; } },
      rejectUnlessPlayer,
      isGameMaster: (req) => req.query.key === GAME_MASTER,
    });
  });

  it('records a heartbeat for the player and answers with no body', async () => {
    const res = await request(app).post(`/api/heartbeat?key=${KEY}&playerId=p1`);

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(heartbeats).toEqual(['p1']);
  });

  it('accepts a heartbeat from a device that has not joined yet, recording nothing', async () => {
    const res = await request(app).post(`/api/heartbeat?key=${KEY}`);

    expect(res.status).toBe(204);
    expect(heartbeats).toEqual([]);
  });

  it('counts every device that sends a heartbeat, joined or not', async () => {
    await request(app).post(`/api/heartbeat?key=${KEY}`);
    await request(app).post(`/api/heartbeat?key=${KEY}&playerId=p1`);
    await request(app).post(`/api/heartbeat?key=${GAME_MASTER}&page=page-1`);

    expect(devices).toBe(3);
  });

  it('refuses a heartbeat without a valid key', async () => {
    const res = await request(app).post('/api/heartbeat?key=WRONG&playerId=p1');

    expect(res.status).toBe(401);
    expect(heartbeats).toEqual([]);
    expect(devices).toBe(0);
  });

  it('records a heartbeat from a Game Master page, and from the Game Master as a player', async () => {
    const res = await request(app).post(`/api/heartbeat?key=${GAME_MASTER}&playerId=p1&page=page-1`);

    expect(res.status).toBe(204);
    expect(gameMasterPages).toEqual([['page-1', 'p1']]);
    expect(heartbeats).toEqual(['p1']);
  });

  it('records a heartbeat from a Game Master page that only watches, with no player', async () => {
    await request(app).post(`/api/heartbeat?key=${GAME_MASTER}&page=page-1`);

    expect(gameMasterPages).toEqual([['page-1', undefined]]);
  });

  it('tells everyone when a heartbeat changes which player is the Game Master', async () => {
    await request(app).post(`/api/heartbeat?key=${GAME_MASTER}&playerId=p1&page=page-1`);
    expect(gameMasterChanges).toBe(0);

    changesGameMaster = true;
    await request(app).post(`/api/heartbeat?key=${GAME_MASTER}&playerId=p2&page=page-1`);
    expect(gameMasterChanges).toBe(1);
  });

  it('records no Game Master heartbeat from a player page', async () => {
    await request(app).post(`/api/heartbeat?key=${KEY}&playerId=p1&page=page-1`);

    expect(gameMasterPages).toEqual([]);
  });
});
