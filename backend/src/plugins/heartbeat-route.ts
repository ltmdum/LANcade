import type { Express, Request, Response } from 'express';
import type { AccessRefusal } from '@lancade/shared';
import type { GameMasterRole } from './game-master-role.js';
import type { Presence } from './presence.js';
import type { EmptySessionReset } from './empty-session-reset.js';

export interface HeartbeatRouteOptions {
  /** Where players' heartbeats are recorded. */
  presence: Pick<Presence, 'heartbeat'>;
  /** Where Game Master pages' heartbeats, and who the Game Master plays as, are recorded. */
  gameMasterRole: Pick<GameMasterRole, 'heartbeat'>;
  /** Called when a heartbeat changes which player is the Game Master, so everyone hears. */
  onGameMasterChange: () => void;
  /**
   * Told about every heartbeat with a valid key, whether or not the device has
   * joined, so the session resets only once every device has gone; null when
   * sessions don't reset.
   */
  emptySessionReset: Pick<EmptySessionReset, 'heartbeat'> | null;
  /**
   * Whether the request carries the Game Master key.
   * @returns True for the Game Master.
   */
  isGameMaster: (req: Request) => boolean;
  /**
   * Reject the request unless it carries a valid key.
   * @returns True when a rejection response was already sent.
   */
  rejectUnlessPlayer: (req: Request, res: Response<AccessRefusal>) => boolean;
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
  const { presence, gameMasterRole, onGameMasterChange, emptySessionReset, rejectUnlessPlayer, isGameMaster } = options;

  app.post('/api/heartbeat', (req: Request, res: Response<AccessRefusal>) => {
    if (rejectUnlessPlayer(req, res)) return;
    emptySessionReset?.heartbeat();
    const playerId = typeof req.query.playerId === 'string' && req.query.playerId ? req.query.playerId : undefined;
    if (playerId) presence.heartbeat(playerId);
    const pageId = req.query.page;
    if (isGameMaster(req) && typeof pageId === 'string' && pageId && gameMasterRole.heartbeat(pageId, playerId)) {
      onGameMasterChange();
    }
    res.status(204).end();
  });
}
