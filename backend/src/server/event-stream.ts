import type { Express, Request, Response } from 'express';
import type { AccessRefusal, ErrorResponse, GameMasterConflictResponse, HandoverEvent } from '@lancade/shared';
import type { Timer } from '../shared/utils/clock.js';
import type { ServerContext } from './context.js';
import { buildPublicState, gameNeedsGameMaster, trackPresence } from './public-state.js';
import {
  classifyRequest, isRateLimited, playerUrlAfterHandover, recordAuthFailure, rejectIfHandedOver, requestPage,
} from './access.js';

/** An event stream, tagged with the device and page it belongs to. */
type EventStreamClient = Response & { sseIp?: string; isGameMaster?: boolean; gameMasterPage?: string };

/**
 * Broadcast the latest state to all SSE clients.
 * @param ctx The server's context.
 */
export function broadcastState(ctx: ServerContext): void {
  if (ctx.gameInstance) ctx.medalRecorder.record(ctx.gameInstance);
  trackPresence(ctx);
  const state = buildPublicState(ctx);
  ctx.lastTakeover = JSON.stringify(state.takeover);
  const payload = JSON.stringify(state);
  for (const client of ctx.sseClients) {
    try {
      client.write(`event: state\ndata: ${payload}\n\n`);
    } catch {
      removeSseClient(ctx, client);
    }
  }
  queueMicrotask(() => admitWaitingPlayers(ctx));
}

/**
 * Admit waiting players if the round they were waiting for has ended. Runs
 * after the broadcast, so never in the middle of a game's own state change.
 * @param ctx The server's context.
 */
function admitWaitingPlayers(ctx: ServerContext): void {
  if (ctx.gameInstance) ctx.waitingPlayers.admit(ctx.gameInstance);
}

/**
 * Remove an SSE client and update the connection tracker.
 * @param ctx The server's context.
 * @param client The SSE response object to remove.
 */
function removeSseClient(ctx: ServerContext, client: EventStreamClient): void {
  if (!ctx.sseClients.has(client)) return;
  const ip = client.sseIp || 'unknown';
  ctx.sseClients.delete(client);
  ctx.sseTracker.remove(ip);
  if (client.isGameMaster && ctx.currentGameMasterClient === client) {
    ctx.currentGameMasterClient = null;
    ctx.gameMasterRole.disconnect(client.gameMasterPage ?? '');
  }
}

/**
 * Tell the Game Master's page, if it is still open, that another player has taken
 * over, then close its live connection so the Game Master slot is free.
 * @param ctx The server's context.
 */
export function endGameMasterConnection(ctx: ServerContext): void {
  const client = ctx.currentGameMasterClient;
  if (!client) return;
  try {
    const event = { playerUrl: playerUrlAfterHandover(ctx) } satisfies HandoverEvent;
    client.write(`event: handover\ndata: ${JSON.stringify(event)}\n\n`);
    client.end();
  } catch {
    // The connection is already gone.
  }
  removeSseClient(ctx, client);
}

/**
 * Reset an empty session, mark players inactive or offline, and offer and
 * grant take-overs on time, every second, broadcasting only when something changed.
 * @param ctx The server's context.
 * @returns The sweep's timer, to stop it when the server closes.
 */
export function startSweep(ctx: ServerContext): Timer {
  return ctx.clock.setInterval(() => {
    ctx.emptySessionReset?.tick();
    const presenceChanged = trackPresence(ctx);
    const handedOver = ctx.gameMasterRole.tick();
    const takeover = JSON.stringify(ctx.gameMasterRole.state(gameNeedsGameMaster(ctx)));
    if (presenceChanged || handedOver || takeover !== ctx.lastTakeover) broadcastState(ctx);
  }, 1000);
}

/**
 * Register `GET /api/events`, the event stream every page listens to.
 * @param app Express app to register the route on.
 * @param ctx The server's context.
 */
export function registerEventStreamRoute(app: Express, ctx: ServerContext): void {
  app.get('/api/events', (req: Request, res: Response) => openEventStream(ctx, req, res));
}

/**
 * Check a request for an event stream, and open it if it may have one.
 * @param ctx The server's context.
 * @param req Express request.
 * @param res Express response.
 */
function openEventStream(
  ctx: ServerContext,
  req: Request,
  res: Response<GameMasterConflictResponse | ErrorResponse | AccessRefusal | string>,
): void {
  if (isRateLimited(ctx, req, res)) return;
  if (rejectIfHandedOver(ctx, req, res)) return;
  const accessLevel = classifyRequest(ctx, req);
  if (!accessLevel) {
    recordAuthFailure(ctx, req);
    res.status(401).send('Unauthorized');
    return;
  }

  const page = requestPage(req);
  if (accessLevel === 'gameMaster' && !ctx.gameMasterRole.canConnect(page)) {
    res.status(409).json({ error: 'game_master_already_connected', message: 'Only one Game Master can connect at a time. The current Game Master must disconnect first.' });
    return;
  }

  const clientIp = req.socket.remoteAddress || 'unknown';
  const connectResult = ctx.sseTracker.canConnect(clientIp);
  if (!connectResult.allowed) {
    const status = connectResult.reason === 'server_busy' ? 503 : 429;
    res.status(status).json({ error: connectResult.reason });
    return;
  }

  streamState(ctx, req, res, { clientIp, gameMasterPage: accessLevel === 'gameMaster' ? page : null });
}

/**
 * Start an event stream: send the state now and after every change, and a
 * heartbeat comment every 30 seconds until the page leaves.
 * @param ctx The server's context.
 * @param req Express request.
 * @param res Express response, which becomes the stream.
 * @param client The device's address, and the Game Master page's id, or null for a player.
 */
function streamState(
  ctx: ServerContext,
  req: Request,
  res: EventStreamClient,
  client: { clientIp: string; gameMasterPage: string | null },
): void {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.write('\n');

  res.sseIp = client.clientIp;
  if (client.gameMasterPage !== null) {
    // The Game Master's own page reconnecting, or another once the Game Master went quiet: drop the stale connection.
    if (ctx.currentGameMasterClient) {
      ctx.currentGameMasterClient.end();
      removeSseClient(ctx, ctx.currentGameMasterClient);
    }
    res.isGameMaster = true;
    res.gameMasterPage = client.gameMasterPage;
    ctx.currentGameMasterClient = res;
    ctx.gameMasterRole.connect(client.gameMasterPage);
  }
  ctx.sseClients.add(res);
  ctx.sseTracker.add(client.clientIp);

  const payload = JSON.stringify(buildPublicState(ctx));
  res.write(`event: state\ndata: ${payload}\n\n`);

  const heartbeat = ctx.clock.setInterval(() => {
    try {
      res.write(':heartbeat\n\n');
    } catch {
      heartbeat.cancel();
      removeSseClient(ctx, res);
    }
  }, 30_000);

  req.on('close', () => {
    heartbeat.cancel();
    removeSseClient(ctx, res);
  });
}
