import type { Express, Request, Response } from 'express';
import type { GameMasterRole } from './game-master-role.js';
import type { Presence } from './presence.js';

export interface HeartbeatRouteOptions {
  /** Where players' heartbeats are recorded. */
  presence: Pick<Presence, 'heartbeat'>;
  /** Where Game Master pages' heartbeats are recorded. */
  gameMasterRole: Pick<GameMasterRole, 'heartbeat'>;
  /**
   * Whether the request carries the Game Master key.
   * @returns True for the Game Master.
   */
  isGameMaster: (req: Request) => boolean;
  /**
   * Reject the request unless it carries a valid key.
   * @returns True when a rejection response was already sent.
   */
  rejectUnlessPlayer: (req: Request, res: Response) => boolean;
}

/**
 * Register `POST /api/heartbeat`, which every page sends every few seconds
 * to say its device is still there. It carries only the key, the page's id
 * and, once the device has joined, its player ID in the query string, and
 * gets an empty 204 back, so it stays as light as possible.
 * @param app Express app to register the route on.
 * @param options Where heartbeats are recorded, and the key checks.
 */
export function registerHeartbeatRoute(app: Express, options: HeartbeatRouteOptions): void {
  const { presence, gameMasterRole, rejectUnlessPlayer, isGameMaster } = options;

  app.post('/api/heartbeat', (req: Request, res: Response) => {
    if (rejectUnlessPlayer(req, res)) return;
    const playerId = req.query.playerId;
    if (typeof playerId === 'string' && playerId) presence.heartbeat(playerId);
    const pageId = req.query.page;
    if (isGameMaster(req) && typeof pageId === 'string' && pageId) gameMasterRole.heartbeat(pageId);
    res.status(204).end();
  });
}
