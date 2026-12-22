import type { Express, Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { registerLocalGuides } from '../shared/routes/local-guides.js';
import { ROOT_STATIC_FILES } from '../shared/utils/root-static-files.js';
import { staticFiles } from '../shared/utils/static-files.js';
import { classifyAccessKey } from '../shared/utils/access-key.js';
import type { ErrorResponse } from '@lancade/shared';
import type { ServerContext } from './context.js';
import { isRateLimited, playerUrlAfterHandover, recordAuthFailure } from './access.js';

/** The status and error code a body the JSON parser refuses is answered with, by the parser's error type. */
const BODY_REFUSALS = new Map<string, { status: number; error: string }>([
  ['entity.parse.failed', { status: 400, error: 'invalid_json' }],
  ['entity.too.large', { status: 413, error: 'body_too_large' }],
  ['encoding.unsupported', { status: 415, error: 'unsupported_encoding' }],
]);

/** The answer to a range no file can satisfy, which `send` passes on with status 416. */
const RANGE_REFUSAL = { status: 416, error: 'range_not_satisfiable' };

/** The answer to any other error. */
const INTERNAL_ERROR = { status: 500, error: 'internal_error' };

/**
 * Register what browsers load: the guides on an offline host, the built
 * frontend and the invite links. Register these after every API route.
 * @param app Express app to register the routes on.
 * @param ctx The server's context.
 */
export function registerPageRoutes(app: Express, ctx: ServerContext): void {
  // On an offline host phones can't reach the LANcade website, so serve the guides and videos here.
  if (ctx.settings.offlineHost) {
    registerLocalGuides(app, ctx.settings.docsDir);
  }

  // Serve static files from frontend build in production
  const frontendDistPath = ctx.settings.staticDir;

  /**
   * Send the SPA entry HTML so the React app can render based on the URL.
   * @param _req Express request.
   * @param res Express response.
   */
  function serveSpa(_req: Request, res: Response): void {
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  }

  if (fs.existsSync(frontendDistPath)) {
    // Built JS/CSS/images live under /assets/
    app.use('/assets', staticFiles(path.join(frontendDistPath, 'assets')));

    // Common root-level static files
    app.get(ROOT_STATIC_FILES, staticFiles(frontendDistPath));

    // Landing pages: the SPA renders an "Use your invite link" message
    app.get(['/', '/gm'], serveSpa);

    // Player invite link
    app.get('/p/:key', (req: Request, res: Response) => {
      if (isRateLimited(ctx, req, res)) return;
      if (!classifyAccessKey(req.params.key, ctx.gameMasterRole.key(), ctx.playerKey)) {
        recordAuthFailure(ctx, req);
      }
      serveSpa(req, res);
    });

    // Game Master invite link
    app.get('/gm/:key', (req: Request, res: Response) => {
      if (isRateLimited(ctx, req, res)) return;
      if (ctx.gameMasterRole.isRetired(req.params.key)) {
        res.redirect(playerUrlAfterHandover(ctx));
        return;
      }
      if (classifyAccessKey(req.params.key, ctx.gameMasterRole.key(), ctx.playerKey) !== 'gameMaster') {
        recordAuthFailure(ctx, req);
      }
      serveSpa(req, res);
    });
  }
}

/**
 * Register the answers for anything no route took: a 404, and the global
 * error handler. Register these last.
 * @param app Express app to register the handlers on.
 * @param ctx The server's context.
 */
export function registerFallbacks(app: Express, ctx: ServerContext): void {
  // Anything else is treated as a probe / bad URL: rate-limited and 404.
  app.use((req: Request, res: Response<ErrorResponse | string>) => {
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    if (isRateLimited(ctx, req, res)) return;
    recordAuthFailure(ctx, req);
    res.status(404).send('Not found');
  });

  app.use(answerError);
}

/**
 * The global error handler: answer a body the JSON parser refused, or a range a file can't
 * satisfy, with its 4xx, and any other error with a generic 500, never leaking stack traces
 * or file paths.
 * @param err The error, with the parser's error type if it refused the body, or `send`'s status.
 * @param _req Express request.
 * @param res Express response.
 * @param _next Unused, but Express knows an error handler by its four parameters.
 */
export function answerError(
  err: Error & { type?: string; status?: number },
  _req: Request,
  res: Response<ErrorResponse>,
  _next: NextFunction,
): void {
  const refusal = err.status === 416 ? RANGE_REFUSAL : BODY_REFUSALS.get(err.type ?? '');
  if (!refusal) console.error(err);
  const { status, error } = refusal ?? INTERNAL_ERROR;
  // A file sets its own headers before it fails, its Content-Range for a 416 among them: keep
  // those, but answer as JSON.
  res.status(status).type('json').json({ error });
}
