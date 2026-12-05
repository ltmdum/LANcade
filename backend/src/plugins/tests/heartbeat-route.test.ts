import { describe, it, expect, beforeEach } from 'vitest';
import express, { Request, Response } from 'express';
import request from 'supertest';
import { registerHeartbeatRoute } from '../heartbeat-route.js';

const KEY = 'PLAYERKEY';
const ADMIN = 'ADMINKEY';

/**
 * Key check used in place of the server's: only `KEY` passes.
 * @param req Express request.
 * @param res Express response.
 * @returns True when the request was rejected.
 */
function rejectUnlessPlayer(req: Request, res: Response): boolean {
  if (req.query.key === KEY || req.query.key === ADMIN) return false;
  res.status(401).json({ error: 'unauthorized' });
  return true;
}

describe('heartbeat route', () => {
  let heartbeats: string[];
  let adminPages: string[];
  let app: express.Express;

  beforeEach(() => {
    heartbeats = [];
    adminPages = [];
    app = express();
    app.use(express.json());
    registerHeartbeatRoute(app, {
      presence: { heartbeat: (id) => heartbeats.push(id) },
      adminRole: { heartbeat: (page) => adminPages.push(page) },
      rejectUnlessPlayer,
      isAdmin: (req) => req.query.key === ADMIN,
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

  it('refuses a heartbeat without a valid key', async () => {
    const res = await request(app).post('/api/heartbeat?key=WRONG&playerId=p1');

    expect(res.status).toBe(401);
    expect(heartbeats).toEqual([]);
  });

  it('records a heartbeat from an admin page, and from the admin as a player', async () => {
    const res = await request(app).post(`/api/heartbeat?key=${ADMIN}&playerId=p1&page=page-1`);

    expect(res.status).toBe(204);
    expect(adminPages).toEqual(['page-1']);
    expect(heartbeats).toEqual(['p1']);
  });

  it('records no admin heartbeat from a player page', async () => {
    await request(app).post(`/api/heartbeat?key=${KEY}&playerId=p1&page=page-1`);

    expect(adminPages).toEqual([]);
  });
});
