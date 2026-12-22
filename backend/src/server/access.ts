import type { Request, Response } from 'express';
import type { AccessRefusal, ErrorResponse, HandedOverResponse } from '@lancade/shared';
import { classifyAccessKey, type AccessLevel } from '../shared/utils/access-key.js';
import type { ServerContext } from './context.js';

/**
 * Classify the access key carried on a request (query string first, body second).
 * @param ctx The server's context.
 * @param req Express request.
 * @returns Access level the key grants, or null when missing or unknown.
 */
export function classifyRequest(ctx: ServerContext, req: Request): AccessLevel | null {
  return classifyAccessKey(requestKey(req), ctx.gameMasterRole.key(), ctx.playerKey);
}

/**
 * The access key carried on a request (query string first, body second).
 * @param req Express request.
 * @returns The key, or null when there is none.
 */
function requestKey(req: Request): string | null {
  const fromQuery = req.query.key;
  if (typeof fromQuery === 'string') return fromQuery;
  const fromBody = (req.body as { key?: unknown } | undefined)?.key;
  return typeof fromBody === 'string' ? fromBody : null;
}

/**
 * The page a request comes from, which each page names when it loads, so
 * the Game Master's own page can always reconnect.
 * @param req Express request.
 * @returns Page id, or empty when the request doesn't say.
 */
export function requestPage(req: Request): string {
  return typeof req.query.page === 'string' ? req.query.page : '';
}

/**
 * Where to send someone using a Game Master link that was retired when another
 * player took over as Game Master.
 * @param ctx The server's context.
 * @returns The player link, saying who the Game Master is now.
 */
export function playerUrlAfterHandover(ctx: ServerContext): string {
  return `/p/${ctx.playerKey}?newGameMaster=${encodeURIComponent(ctx.gameMasterRole.lastHandover() ?? '')}`;
}

/**
 * Answer a request that uses a retired Game Master key by pointing it at the
 * player link, rather than treating it as a failed access attempt.
 * @param ctx The server's context.
 * @param req Express request.
 * @param res Express response.
 * @returns True if the key was retired and the response was sent.
 */
export function rejectIfHandedOver(ctx: ServerContext, req: Request, res: Response<HandedOverResponse>): boolean {
  const key = requestKey(req);
  if (!key || !ctx.gameMasterRole.isRetired(key)) return false;
  res.status(410).json({ error: 'game_master_handed_over', playerUrl: playerUrlAfterHandover(ctx) });
  return true;
}

/**
 * Check rate limit for a client IP. If blocked, sends a 429 response.
 * @param ctx The server's context.
 * @param req Express request.
 * @param res Express response.
 * @returns True if the request is blocked and a response was sent.
 */
export function isRateLimited(ctx: ServerContext, req: Request, res: Response<ErrorResponse>): boolean {
  const ip = req.socket.remoteAddress || 'unknown';
  const remaining = ctx.authRateLimiter.isBlocked(ip);
  if (remaining > 0) {
    res.setHeader('Retry-After', String(remaining));
    res.status(429).json({ error: 'too_many_attempts' });
    return true;
  }
  return false;
}

/**
 * Record a failed auth attempt for a client IP.
 * Logs a warning when an IP is blocked.
 * @param ctx The server's context.
 * @param req Express request.
 */
export function recordAuthFailure(ctx: ServerContext, req: Request): void {
  const ip = req.socket.remoteAddress || 'unknown';
  const justBlocked = ctx.authRateLimiter.recordFailure(ip);
  if (justBlocked) {
    console.warn(`Rate limit: ${ip} blocked for 60s after 10 failed attempts`);
  }
}

/**
 * Reject a request whose key is missing or invalid for the required level.
 * Records an auth failure for rate-limiting and sends an Unauthorized response.
 * @param ctx The server's context.
 * @param req Express request.
 * @param res Express response.
 * @param required Required access level ('player' allows Game Master too).
 * @returns True if the request was rejected (response already sent).
 */
export function rejectIfUnauthorized(
  ctx: ServerContext,
  req: Request,
  res: Response<AccessRefusal>,
  required: AccessLevel,
): boolean {
  if (isRateLimited(ctx, req, res)) return true;
  if (rejectIfHandedOver(ctx, req, res)) return true;
  const level = classifyRequest(ctx, req);
  if (!level || (required === 'gameMaster' && level !== 'gameMaster')) {
    recordAuthFailure(ctx, req);
    res.status(401).json({ error: 'unauthorized' });
    return true;
  }
  return false;
}
