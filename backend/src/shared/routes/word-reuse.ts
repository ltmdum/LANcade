import type { Express, Request, Response } from 'express';
import type { AccessRefusal, ErrorResponse, WordReuseResponse, WordReuseSetResponse } from '@lancade/shared';
import type { SessionStore } from '../stores/session-store.js';

/** Session store key holding whether words from previous games may be reused. */
export const WORD_REUSE_KEY = 'shared:reuse-enabled';

export interface WordReuseRouteOptions {
  /** Session store shared by every game. */
  sessionStore: SessionStore;
  /**
   * Reject the request unless it carries the Game Master key.
   * @returns True when a rejection response was already sent.
   */
  rejectUnlessGameMaster: (req: Request, res: Response<AccessRefusal>) => boolean;
}

/**
 * Register the Game Master's endpoints for the "allow words from previous games"
 * setting. `GET` reports `{ enabled }` (true when never set); `PUT` accepts
 * `{ enabled: boolean }` and rejects anything else.
 * @param app Express app to register the routes on.
 * @param options Session store and Game Master check.
 */
export function registerWordReuseRoutes(app: Express, options: WordReuseRouteOptions): void {
  const { sessionStore, rejectUnlessGameMaster } = options;

  app.get('/api/game-master/word-reuse', (req: Request, res: Response<WordReuseResponse | AccessRefusal>) => {
    if (rejectUnlessGameMaster(req, res)) return;
    res.json({ enabled: sessionStore.get<boolean>(WORD_REUSE_KEY) !== false });
  });

  app.put('/api/game-master/word-reuse', (req: Request, res: Response<WordReuseSetResponse | ErrorResponse | AccessRefusal>) => {
    if (rejectUnlessGameMaster(req, res)) return;
    const enabled: unknown = req.body?.enabled;
    if (typeof enabled !== 'boolean') {
      res.status(400).json({ error: 'invalid_value' });
      return;
    }
    sessionStore.set(WORD_REUSE_KEY, enabled);
    res.json({ ok: true, enabled });
  });
}
