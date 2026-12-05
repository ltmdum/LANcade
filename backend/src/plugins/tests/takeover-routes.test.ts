import { describe, it, expect, beforeEach, vi } from 'vitest';
import express, { Request, Response } from 'express';
import request from 'supertest';
import { registerTakeoverRoutes } from '../takeover-routes.js';
import { createAdminRole, TAKEOVER_AFTER_MS, type AdminRole } from '../admin-role.js';
import { createPlayerStore, type PlayerStore } from '../../shared/stores/player-store.js';

const PLAYER = 'PLAYERKEY';
const ADMIN = 'ADMINKEY';

/**
 * Key check used in place of the server's.
 * @param level The access level the route needs.
 * @returns A check that passes the admin key, and the player key for player routes.
 */
function rejectUnless(level: 'player' | 'admin') {
  return (req: Request, res: Response): boolean => {
    const key = req.query.key;
    if (key === ADMIN || (level === 'player' && key === PLAYER)) return false;
    res.status(401).json({ error: 'unauthorized' });
    return true;
  };
}

describe('take-over routes', () => {
  let clock: { now: number };
  let adminRole: AdminRole;
  let playerStore: PlayerStore;
  let onChange: ReturnType<typeof vi.fn>;
  let app: express.Express;
  let alice: string;

  beforeEach(() => {
    clock = { now: 0 };
    adminRole = createAdminRole({ now: () => clock.now, newKey: () => `KEY${clock.now}` });
    adminRole.connect('admin-page');
    adminRole.disconnect('admin-page');
    playerStore = createPlayerStore();
    alice = playerStore.joinPlayer({ name: 'Alice' }).playerId!;
    onChange = vi.fn();
    app = express();
    app.use(express.json());
    registerTakeoverRoutes(app, {
      adminRole,
      playerStore,
      onChange,
      rejectUnlessPlayer: rejectUnless('player'),
      rejectUnlessAdmin: rejectUnless('admin'),
    });
  });

  /**
   * Ask to take over as a player.
   * @param playerId Who asks.
   * @returns The response.
   */
  function ask(playerId: string) {
    return request(app).post(`/api/takeover/request?key=${PLAYER}`).send({ playerId });
  }

  it('refuses while the admin is around', async () => {
    const res = await ask(alice);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'admin_online' });
  });

  it('lets a current player ask once the admin has been away, and tells everyone', async () => {
    clock.now = TAKEOVER_AFTER_MS;
    const res = await ask(alice);

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(adminRole.state(true).request?.name).toBe('Alice');
    expect(onChange).toHaveBeenCalled();
  });

  it('refuses someone who is not a current player', async () => {
    clock.now = TAKEOVER_AFTER_MS;
    const res = await ask('stranger');
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'not_a_player' });
  });

  it('lets the admin answer, and only the admin', async () => {
    clock.now = TAKEOVER_AFTER_MS;
    const { body } = await ask(alice);

    expect((await request(app).post(`/api/takeover/answer?key=${PLAYER}`).send({ accept: true })).status).toBe(401);
    const answer = await request(app).post(`/api/takeover/answer?key=${ADMIN}`).send({ accept: true });
    expect(answer.status).toBe(200);

    const claim = await request(app).post(`/api/takeover/claim?key=${PLAYER}`).send({ token: body.token });
    expect(claim.status).toBe(200);
    expect(claim.body).toEqual({ key: adminRole.key() });
  });

  it('reports an answer when nobody has asked', async () => {
    const res = await request(app).post(`/api/takeover/answer?key=${ADMIN}`).send({ accept: false });
    expect(res.status).toBe(409);
  });

  it('refuses a claim that has not been granted', async () => {
    const res = await request(app).post(`/api/takeover/claim?key=${PLAYER}`).send({ token: 'nope' });
    expect(res.status).toBe(403);
  });
});
