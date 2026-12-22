import type { Express, Request, Response } from 'express';
import type {
  CategoriesChosen, CategoryChosen, ErrorResponse, OkResponse, Refusal, SelectGameResponse,
} from '@lancade/shared';
import { START_COUNTDOWN_TAIL_MS } from '../plugins/countdown.js';
import { gameRegistry, canSwitchGames, hasEnoughPlayers } from '../plugins/index.js';
import { registerWordReuseRoutes } from '../shared/routes/word-reuse.js';
import { validateCategory } from '../shared/utils/input-validation.js';
import type { ServerContext } from './context.js';
import { rejectIfUnauthorized } from './access.js';
import { broadcastState } from './event-stream.js';
import { cancelPendingStart, ensureGame, getGameInstance } from './current-game.js';

/** A route handler that needs the server's context. */
type ContextHandler = (ctx: ServerContext, req: Request, res: Response) => void;

/**
 * Register the routes only the Game Master may use: starting rounds,
 * choosing categories and games, ejecting players, ending the game, word
 * reuse and game settings.
 * @param app Express app to register the routes on.
 * @param ctx The server's context.
 */
export function registerGameMasterRoutes(app: Express, ctx: ServerContext): void {
  const routes: [string, ContextHandler][] = [
    ['/api/game-master/start', startRound],
    ['/api/game-master/category', chooseCategory],
    ['/api/game-master/game', chooseGame],
    ['/api/game-master/eject', ejectPlayer],
    ['/api/game-master/end', endGame],
    ['/api/game-master/settings', updateSettings],
  ];
  for (const [route, handler] of routes) {
    app.post(route, (req: Request, res: Response) => {
      if (rejectIfUnauthorized(ctx, req, res, 'gameMaster')) return;
      handler(ctx, req, res);
    });
  }

  registerWordReuseRoutes(app, {
    sessionStore: ctx.sessionStore,
    rejectUnlessGameMaster: (req, res) => rejectIfUnauthorized(ctx, req, res, 'gameMaster'),
  });
}

/**
 * `POST /api/game-master/start`: start a round, after the game's pre-round
 * countdown if it has one.
 * @param ctx The server's context.
 * @param req Express request.
 * @param res Express response.
 */
function startRound(ctx: ServerContext, req: Request, res: Response<OkResponse | ErrorResponse>): void {
  const game = getGameInstance(ctx, res);
  if (!game) return;

  const payload = req.body;
  const durationMs = parseInt(payload.durationMs, 10);
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    res.status(400).json({ error: 'invalid_duration' });
    return;
  }

  const definition = gameRegistry.getGame(ctx.selectedGameId);
  const enoughPlayers = () => hasEnoughPlayers(ctx.playerStore.getPlayerIds().length, definition?.minPlayers);
  if (!enoughPlayers()) {
    res.status(409).json({ error: 'not_enough_players' });
    return;
  }
  const countdownMs = definition?.startCountdownMs ?? 0;

  if (countdownMs > 0) {
    cancelPendingStart(ctx);
    const now = ctx.clock.now();
    ctx.pendingStart = { startedAt: now, startsAt: now + countdownMs + START_COUNTDOWN_TAIL_MS };
    ctx.pendingStartTimer = ctx.clock.setTimeout(() => {
      ctx.pendingStartTimer = null;
      ctx.pendingStart = null;
      // Someone may have been ejected during the countdown.
      if (enoughPlayers()) game.startRound(durationMs);
      else broadcastState(ctx);
    }, countdownMs + START_COUNTDOWN_TAIL_MS);
  } else {
    cancelPendingStart(ctx);
    game.startRound(durationMs);
  }

  broadcastState(ctx);
  res.json({ ok: true });
}

/**
 * `POST /api/game-master/category`: choose, randomise or add categories.
 * @param ctx The server's context.
 * @param req Express request.
 * @param res Express response.
 */
function chooseCategory(
  ctx: ServerContext,
  req: Request,
  res: Response<CategoryChosen | CategoriesChosen | Refusal | ErrorResponse>,
): void {
  const game = getGameInstance(ctx, res);
  if (!game) return;

  const payload = req.body;
  let result: CategoryChosen | CategoriesChosen | Refusal;

  if (payload && Array.isArray(payload.categories)) {
    if (typeof game.selectCategories !== 'function') {
      res.status(400).json({ error: 'invalid_request' });
      return;
    }
    result = game.selectCategories(payload.categories);
  } else if (payload && payload.random && typeof game.selectRandomCategories === 'function') {
    result = game.selectRandomCategories(payload.count);
  } else if (payload && payload.random && typeof game.selectRandomCategory === 'function') {
    result = game.selectRandomCategory();
  } else if (payload && payload.addCustom && typeof game.addCategory === 'function') {
    const catCheck = validateCategory(payload.addCustom);
    if (!catCheck.ok) {
      res.status(400).json({ error: catCheck.reason });
      return;
    }
    result = game.addCategory(catCheck.value);
  } else if (typeof game.selectCategory === 'function') {
    result = game.selectCategory(payload.category);
  } else {
    res.status(400).json({ error: 'invalid_request' });
    return;
  }

  if (!result.ok) {
    res.status(400).json(result);
    return;
  }

  res.json(result);
}

/**
 * `POST /api/game-master/game`: switch to another game, outside a round.
 * @param ctx The server's context.
 * @param req Express request.
 * @param res Express response.
 */
function chooseGame(ctx: ServerContext, req: Request, res: Response<SelectGameResponse | ErrorResponse>): void {
  const payload = req.body;
  const gameId = payload.gameId;
  if (!gameRegistry.isEnabled(gameId)) {
    res.status(400).json({ error: 'unknown_game' });
    return;
  }

  if (!canSwitchGames(ctx.gameInstance)) {
    res.status(409).json({ error: 'round_active' });
    return;
  }

  cancelPendingStart(ctx);
  ensureGame(ctx, gameId);
  broadcastState(ctx);
  res.json({ ok: true, selectedGameId: gameId });
}

/**
 * `POST /api/game-master/eject`: take a player or waiting player out of the session.
 * @param ctx The server's context.
 * @param req Express request.
 * @param res Express response.
 */
function ejectPlayer(ctx: ServerContext, req: Request, res: Response<OkResponse | ErrorResponse>): void {
  const payload = req.body;
  const playerId = payload.playerId;
  if (!playerId || typeof playerId !== 'string') {
    res.status(400).json({ error: 'invalid_player' });
    return;
  }

  const game = getGameInstance(ctx, res);
  if (!game) return;

  const outcome = ctx.waitingPlayers.eject(game, playerId, gameRegistry.getGame(ctx.selectedGameId)?.minPlayers);
  if (!outcome.ok) {
    res.status(outcome.error === 'player_not_found' ? 404 : 409).json({ error: outcome.error });
    return;
  }

  res.json({ ok: true });
}

/**
 * `POST /api/game-master/end`: end the game early.
 * @param ctx The server's context.
 * @param req Express request.
 * @param res Express response.
 */
function endGame(ctx: ServerContext, req: Request, res: Response<OkResponse | Refusal | ErrorResponse>): void {
  const game = getGameInstance(ctx, res);
  if (!game) return;

  if (typeof game.endGame !== 'function') {
    res.status(400).json({ error: 'not_supported' });
    return;
  }

  const result = game.endGame();
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }

  res.json({ ok: true });
}

/**
 * `POST /api/game-master/settings`: change the game's own settings.
 * @param ctx The server's context.
 * @param req Express request.
 * @param res Express response.
 */
function updateSettings(ctx: ServerContext, req: Request, res: Response<OkResponse | Refusal | ErrorResponse>): void {
  const game = getGameInstance(ctx, res);
  if (!game) return;

  if (typeof game.updateSettings !== 'function') {
    res.status(400).json({ error: 'not_supported' });
    return;
  }

  const payload = req.body;
  if (!payload || typeof payload.settings !== 'object' || payload.settings === null) {
    res.status(400).json({ error: 'invalid_request' });
    return;
  }

  const result = game.updateSettings(payload.settings);
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }

  res.json({ ok: true });
}
