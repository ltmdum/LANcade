import type { Express, Request, Response } from 'express';
import type {
  AccessRefusal, ErrorResponse, GameMasterConflictResponse, GamesResponse, JoinPlayerResponse, OkResponse, ServerState,
} from '@lancade/shared';
import { gameRegistry, registerCatalogueRoute } from '../plugins/index.js';
import { registerRoundRoutes } from '../plugins/round-routes.js';
import { registerHeartbeatRoute } from '../plugins/heartbeat-route.js';
import { registerTakeoverRoutes } from '../plugins/takeover-routes.js';
import { validatePlayerName } from '../shared/utils/input-validation.js';
import type { ServerContext } from './context.js';
import { classifyRequest, rejectIfUnauthorized, requestPage } from './access.js';
import { broadcastState, registerEventStreamRoute } from './event-stream.js';
import { buildPublicState } from './public-state.js';
import { getGameInstance } from './current-game.js';

/**
 * Register the routes every page uses: the health check, the state, the
 * event stream, joining, the catalogue, heartbeats, taking over as Game
 * Master and acting in a round.
 * @param app Express app to register the routes on.
 * @param ctx The server's context.
 */
export function registerSessionRoutes(app: Express, ctx: ServerContext): void {
  const rejectUnlessPlayer = (req: Request, res: Response<AccessRefusal>) => rejectIfUnauthorized(ctx, req, res, 'player');
  const isGameMaster = (req: Request) => classifyRequest(ctx, req) === 'gameMaster';

  // Health check
  app.get('/health', (req: Request, res: Response<OkResponse>) => {
    res.json({ ok: true });
  });

  // API routes
  app.get('/api/state', (req: Request, res: Response<ServerState | GameMasterConflictResponse | AccessRefusal>) => {
    if (rejectIfUnauthorized(ctx, req, res, 'player')) return;
    if (classifyRequest(ctx, req) === 'gameMaster' && !ctx.gameMasterRole.canConnect(requestPage(req))) {
      res.status(409).json({ error: 'game_master_already_connected', message: 'Only one Game Master can connect at a time.' });
      return;
    }
    res.json(buildPublicState(ctx));
  });

  app.get('/api/games', (req: Request, res: Response<GamesResponse | AccessRefusal>) => {
    if (rejectIfUnauthorized(ctx, req, res, 'player')) return;
    res.json({
      selectedGameId: ctx.selectedGameId,
      games: gameRegistry.listEnabledGames(),
    });
  });

  registerEventStreamRoute(app, ctx);

  app.post('/api/players/join', (req: Request, res: Response) => joinPlayer(ctx, req, res));

  registerCatalogueRoute(app, {
    getGames: () => Object.values(gameRegistry.getEnabledGames()),
    rejectUnlessPlayer,
    localVideos: ctx.settings.offlineHost,
  });

  registerHeartbeatRoute(app, {
    presence: ctx.presence,
    gameMasterRole: ctx.gameMasterRole,
    onGameMasterChange: () => broadcastState(ctx),
    emptySessionReset: ctx.emptySessionReset,
    rejectUnlessPlayer,
    isGameMaster,
  });

  registerTakeoverRoutes(app, {
    gameMasterRole: ctx.gameMasterRole,
    playerStore: ctx.playerStore,
    onChange: () => broadcastState(ctx),
    rejectUnlessPlayer,
    rejectUnlessGameMaster: (req, res) => rejectIfUnauthorized(ctx, req, res, 'gameMaster'),
  });

  registerRoundRoutes(app, {
    getGame: () => ctx.gameInstance,
    playerStore: ctx.playerStore,
    rejectUnlessPlayer,
    isGameMaster,
  });
}

/**
 * `POST /api/players/join`: join the game, or wait to join it if a round is
 * being played.
 * @param ctx The server's context.
 * @param req Express request.
 * @param res Express response.
 */
function joinPlayer(ctx: ServerContext, req: Request, res: Response<JoinPlayerResponse | ErrorResponse | AccessRefusal>): void {
  if (rejectIfUnauthorized(ctx, req, res, 'player')) return;
  const payload = req.body;

  const game = getGameInstance(ctx, res);
  if (!game) return;

  const nameCheck = validatePlayerName(payload.name);
  if (!nameCheck.ok) {
    res.status(400).json({ error: nameCheck.reason });
    return;
  }

  const result = ctx.waitingPlayers.join(
    game,
    {
      name: nameCheck.value,
      playerId: typeof payload.playerId === 'string' ? payload.playerId : undefined,
    },
    gameRegistry.getGame(ctx.selectedGameId)?.maxPlayers
  );

  if (!result.ok) {
    const status = result.error === 'name_taken' ? 409 : 400;
    res.status(status).json({ error: result.error });
    return;
  }

  res.json({ playerId: result.playerId, name: result.name, waiting: result.waiting });
}
