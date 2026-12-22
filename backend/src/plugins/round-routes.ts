import type { Express, Request, Response } from 'express';
import type { AccessRefusal, ErrorResponse, OkResponse, Refusal, SubmitWordResponse, WordRefusal } from '@lancade/shared';
import type { PlayerStore } from '../shared/stores/player-store.js';
import { validateWord } from '../shared/utils/input-validation.js';
import type { BaseGame } from './types.js';

/** What finishing a round, voting or a game action answers with. */
type RoundRouteBody = OkResponse | Refusal | ErrorResponse | AccessRefusal;

export interface RoundRouteOptions {
  /**
   * The current game.
   * @returns The game, or null when none is active.
   */
  getGame: () => BaseGame | null;
  /** The shared player store, holding everyone who may act in the game. */
  playerStore: PlayerStore;
  /**
   * Reject the request unless it carries a valid key.
   * @returns True when a rejection response was already sent.
   */
  rejectUnlessPlayer: (req: Request, res: Response<AccessRefusal>) => boolean;
  /**
   * Whether the request carries the Game Master key. The Game Master may act without
   * being a player, e.g. to skip a letter or show a round's results.
   * @returns True for the Game Master.
   */
  isGameMaster: (req: Request) => boolean;
}

/**
 * Register the endpoints players act through during a game: submitting
 * words, finishing a timed round, voting and game-specific actions. Only
 * current players and the Game Master may act; waiting players and ejected players
 * are refused.
 * @param app Express app to register the routes on.
 * @param options The current game, the player store and the key check.
 */
export function registerRoundRoutes(app: Express, options: RoundRouteOptions): void {
  const { getGame, playerStore, rejectUnlessPlayer, isGameMaster } = options;

  /**
   * Run the key check, then find the current game and check that the request
   * comes from one of its current players or the Game Master.
   * @param req Express request.
   * @param res Express response.
   * @returns The game, or null when a rejection response was already sent.
   */
  function gameForPlayer(req: Request, res: Response<ErrorResponse | AccessRefusal>): BaseGame | null {
    if (rejectUnlessPlayer(req, res)) return null;
    const game = getGame();
    if (!game) {
      res.status(503).json({ error: 'no_game_active' });
      return null;
    }
    const playerId: unknown = req.body?.playerId;
    const isPlayer = typeof playerId === 'string' && playerStore.hasPlayer(playerId);
    if (!isPlayer && !isGameMaster(req)) {
      res.status(403).json({ error: 'not_a_player' });
      return null;
    }
    return game;
  }

  app.post('/api/round/submit', (req: Request, res: Response<SubmitWordResponse | WordRefusal | ErrorResponse | AccessRefusal>) => {
    const game = gameForPlayer(req, res);
    if (!game) return;
    const payload = req.body;

    const wordCheck = validateWord(payload.word ?? '');
    if (!wordCheck.ok) {
      res.status(400).json({ error: wordCheck.reason });
      return;
    }

    const result = game.submitWord(payload.playerId, wordCheck.value, payload.category);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }

    res.json({ ...result, accepted: true });
  });

  app.post('/api/round/finish', (req: Request, res: Response<RoundRouteBody>) => {
    const game = gameForPlayer(req, res);
    if (!game) return;
    const payload = req.body;

    const roundId = parseInt(payload.roundId, 10);
    if (!Number.isFinite(roundId)) {
      res.status(400).json({ error: 'invalid_round' });
      return;
    }

    if (typeof game.finishRound !== 'function') {
      res.status(400).json({ error: 'not_supported' });
      return;
    }

    const result = game.finishRound(payload.playerId, roundId);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }

    res.json({ ok: true });
  });

  app.post('/api/round/votes', (req: Request, res: Response<RoundRouteBody>) => {
    const game = gameForPlayer(req, res);
    if (!game) return;
    const payload = req.body;

    let votePayload: unknown = payload;
    if (Object.prototype.hasOwnProperty.call(payload, 'downvotedWordIds')) {
      votePayload = payload.downvotedWordIds;
    } else if (Object.prototype.hasOwnProperty.call(payload, 'votes')) {
      votePayload = payload.votes;
    }
    const result = game.submitVotes(payload.playerId, votePayload);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }

    res.json({ ok: true });
  });

  app.post('/api/round/action', (req: Request, res: Response<RoundRouteBody>) => {
    const game = gameForPlayer(req, res);
    if (!game) return;
    const payload = req.body;

    if (typeof game.handleAction !== 'function') {
      res.status(400).json({ error: 'not_supported' });
      return;
    }

    const result = game.handleAction(payload.playerId, payload.action);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }

    res.json(result);
  });
}
