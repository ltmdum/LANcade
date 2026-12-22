import type { Express, Request, Response } from 'express';
import type {
  AccessRefusal, ErrorResponse, OkResponse, TakeoverAskResponse, TakeoverClaimResponse,
} from '@lancade/shared';
import type { PlayerStore } from '../shared/stores/player-store.js';
import type { GameMasterRole } from './game-master-role.js';

export interface TakeoverRouteOptions {
  /** Who holds the Game Master role. */
  gameMasterRole: GameMasterRole;
  /** The shared player store: only current players may ask to take over. */
  playerStore: PlayerStore;
  /** Called after anything changes, to broadcast the new state. */
  onChange: () => void;
  /**
   * Reject the request unless it carries a valid key.
   * @returns True when a rejection response was already sent.
   */
  rejectUnlessPlayer: (req: Request, res: Response<AccessRefusal>) => boolean;
  /**
   * Reject the request unless it carries the Game Master key.
   * @returns True when a rejection response was already sent.
   */
  rejectUnlessGameMaster: (req: Request, res: Response<AccessRefusal>) => boolean;
}

/**
 * Register the endpoints for taking over as Game Master: a current player asks
 * (`request`, which returns a private claim token), the Game Master answers
 * (`answer`), and once granted the player swaps their token for the new
 * Game Master key (`claim`). A device that was Game Master can also `check`
 * its key is still current, to go back to its Game Master link when it returns.
 * @param app Express app to register the routes on.
 * @param options The Game Master role, the player store, a change callback and the key checks.
 */
export function registerTakeoverRoutes(app: Express, options: TakeoverRouteOptions): void {
  const { gameMasterRole, playerStore, onChange, rejectUnlessPlayer, rejectUnlessGameMaster } = options;

  app.get('/api/takeover/check', (req: Request, res: Response<AccessRefusal>) => {
    if (rejectUnlessGameMaster(req, res)) return;
    res.status(204).end();
  });

  app.post('/api/takeover/request', (req: Request, res: Response<TakeoverAskResponse | ErrorResponse | AccessRefusal>) => {
    if (rejectUnlessPlayer(req, res)) return;
    const playerId: unknown = req.body?.playerId;
    if (typeof playerId !== 'string' || !playerStore.hasPlayer(playerId)) {
      res.status(403).json({ error: 'not_a_player' });
      return;
    }
    const outcome = gameMasterRole.request({ id: playerId, name: playerStore.getPlayerName(playerId) });
    if (!outcome.ok) {
      res.status(409).json({ error: outcome.error });
      return;
    }
    onChange();
    res.json({ token: outcome.token });
  });

  app.post('/api/takeover/answer', (req: Request, res: Response<OkResponse | ErrorResponse | AccessRefusal>) => {
    if (rejectUnlessGameMaster(req, res)) return;
    if (!gameMasterRole.answer(req.body?.accept === true)) {
      res.status(409).json({ error: 'no_request' });
      return;
    }
    onChange();
    res.json({ ok: true });
  });

  app.post('/api/takeover/claim', (req: Request, res: Response<TakeoverClaimResponse | ErrorResponse | AccessRefusal>) => {
    if (rejectUnlessPlayer(req, res)) return;
    const token: unknown = req.body?.token;
    const outcome = typeof token === 'string' ? gameMasterRole.claim(token) : { ok: false as const };
    if (!outcome.ok) {
      res.status(403).json({ error: 'not_granted' });
      return;
    }
    res.json({ key: outcome.key });
  });
}
