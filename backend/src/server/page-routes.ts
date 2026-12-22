import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { registerLocalGuides } from '../shared/routes/local-guides.js';
import { ROOT_STATIC_FILES } from '../shared/utils/root-static-files.js';
import { classifyAccessKey } from '../shared/utils/access-key.js';
import type { ErrorResponse } from '@lancade/shared';
import type { ServerContext } from './context.js';
import { isRateLimited, playerUrlAfterHandover, recordAuthFailure } from './access.js';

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
    app.use('/assets', express.static(path.join(frontendDistPath, 'assets')));

    // Common root-level static files
    app.get(ROOT_STATIC_FILES, (req: Request, res: Response, next: NextFunction) => {
      res.sendFile(path.join(frontendDistPath, req.path.slice(1)), (err) => {
        if (err) next();
      });
    });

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
 * Register the answers for anything no route took: a 404, and a generic 500
 * for errors. Register these last.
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

  // Global error handler — catches unhandled route errors and returns
  // a generic JSON response without leaking stack traces or file paths.
  app.use((err: Error, _req: Request, res: Response<ErrorResponse>, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  });
}
