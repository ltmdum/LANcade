import type { Response } from 'express';
import type { ErrorResponse } from '@lancade/shared';
import { gameRegistry, type BaseGame } from '../plugins/index.js';
import type { ServerContext } from './context.js';
import { broadcastState } from './event-stream.js';
import { randomKey } from './random-key.js';

/**
 * Cancel a pending pre-round countdown without broadcasting.
 * @param ctx The server's context.
 */
export function cancelPendingStart(ctx: ServerContext): void {
  ctx.pendingStartTimer?.cancel();
  ctx.pendingStartTimer = null;
  ctx.pendingStart = null;
}

/**
 * Ensure a game instance is initialized for the given game id.
 * @param ctx The server's context.
 * @param gameId Game identifier to load.
 * @returns True when a game instance is active.
 */
export function ensureGame(ctx: ServerContext, gameId: string): boolean {
  const definition = gameRegistry.getGame(gameId);
  if (!definition) {
    return false;
  }
  if (ctx.gameInstance && typeof ctx.gameInstance.dispose === 'function') {
    ctx.gameInstance.dispose();
  }
  ctx.selectedGameId = gameId;
  ctx.gameInstance = definition.factory({
    clock: ctx.clock,
    clientGraceMs: ctx.settings.clientGraceMs,
    onStateChange: () => broadcastState(ctx),
    playerStore: ctx.playerStore,
    sessionStore: ctx.sessionStore,
  });
  return true;
}

/**
 * Activate the default game if needed.
 * @param ctx The server's context.
 */
export function enableDefaultGame(ctx: ServerContext): void {
  if (!ensureGame(ctx, ctx.selectedGameId)) {
    ctx.selectedGameId = ctx.defaultGameId;
    if (ctx.selectedGameId) {
      ensureGame(ctx, ctx.selectedGameId);
    }
  }
}

/**
 * Finish resetting the session, as if the server had just started: back to
 * the default game, with a new session id. The player link stays the same.
 * @param ctx The server's context.
 */
export function resetToDefaultGame(ctx: ServerContext): void {
  cancelPendingStart(ctx);
  ctx.selectedGameId = ctx.defaultGameId;
  enableDefaultGame(ctx);
  ctx.sessionId = randomKey(ctx.settings.keyLength);
  console.log('Nobody was connected, so the session was reset.');
}

/**
 * Get the active game instance or send a 503 response.
 * @param ctx The server's context.
 * @param res Express response (used to send 503 if no game is active).
 * @returns The game instance, or null if a 503 was sent.
 */
export function getGameInstance(ctx: ServerContext, res: Response<ErrorResponse>): BaseGame | null {
  if (!ctx.gameInstance) {
    res.status(503).json({ error: 'no_game_active' });
    return null;
  }
  return ctx.gameInstance;
}
