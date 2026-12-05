import type { Express, Request, Response } from 'express';
import type { PlayerStore } from '../shared/stores/player-store.js';
import type { AdminRole } from './admin-role.js';

export interface TakeoverRouteOptions {
  /** Who holds the admin role. */
  adminRole: AdminRole;
  /** The shared player store: only current players may ask to take over. */
  playerStore: PlayerStore;
  /** Called after anything changes, to broadcast the new state. */
  onChange: () => void;
  /**
   * Reject the request unless it carries a valid key.
   * @returns True when a rejection response was already sent.
   */
  rejectUnlessPlayer: (req: Request, res: Response) => boolean;
  /**
   * Reject the request unless it carries the admin key.
   * @returns True when a rejection response was already sent.
   */
  rejectUnlessAdmin: (req: Request, res: Response) => boolean;
}

/**
 * Register the endpoints for taking over as admin: a current player asks
 * (`request`, which returns a private claim token), the admin answers
 * (`answer`), and once granted the player swaps their token for the new
 * admin key (`claim`).
 * @param app Express app to register the routes on.
 * @param options The admin role, the player store, a change callback and the key checks.
 */
export function registerTakeoverRoutes(app: Express, options: TakeoverRouteOptions): void {
  const { adminRole, playerStore, onChange, rejectUnlessPlayer, rejectUnlessAdmin } = options;

  app.post('/api/takeover/request', (req: Request, res: Response) => {
    if (rejectUnlessPlayer(req, res)) return;
    const playerId: unknown = req.body?.playerId;
    if (typeof playerId !== 'string' || !playerStore.hasPlayer(playerId)) {
      res.status(403).json({ error: 'not_a_player' });
      return;
    }
    const outcome = adminRole.request({ id: playerId, name: playerStore.getPlayerName(playerId) });
    if (!outcome.ok) {
      res.status(409).json({ error: outcome.error });
      return;
    }
    onChange();
    res.json({ token: outcome.token });
  });

  app.post('/api/takeover/answer', (req: Request, res: Response) => {
    if (rejectUnlessAdmin(req, res)) return;
    if (!adminRole.answer(req.body?.accept === true)) {
      res.status(409).json({ error: 'no_request' });
      return;
    }
    onChange();
    res.json({ ok: true });
  });

  app.post('/api/takeover/claim', (req: Request, res: Response) => {
    if (rejectUnlessPlayer(req, res)) return;
    const token: unknown = req.body?.token;
    const outcome = typeof token === 'string' ? adminRole.claim(token) : { ok: false as const };
    if (!outcome.ok) {
      res.status(403).json({ error: 'not_granted' });
      return;
    }
    res.json({ key: outcome.key });
  });
}
