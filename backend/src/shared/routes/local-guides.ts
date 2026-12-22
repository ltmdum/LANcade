import path from 'path';
import express, { type Express, type Request, type Response } from 'express';
import { LOCAL_DOCS_PATH } from '@lancade/shared';
import { staticFiles } from '../utils/static-files.js';

/**
 * The guides' own Content Security Policy. They are plain pages, each with its own inline
 * `<style>`, so they may use inline styles, but they run no scripts and load nothing from
 * anywhere else.
 */
export const GUIDE_CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'none'",
  "style-src 'unsafe-inline'",
  "img-src 'self'",
  "media-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

/**
 * Serve this server's own copy of the guides, their screenshots, the icon they show and the
 * demo videos, under `/docs`, for an offline host, where phones can't reach the LANcade
 * website. Nothing else in the docs folder is served, and a missing file is answered here, so
 * it never counts against the player as a bad URL.
 * @param app Express app to register the routes on.
 * @param docsDir The `docs` folder: `games/`, `videos/` and `icon.png`.
 */
export function registerLocalGuides(app: Express, docsDir: string): void {
  const docs = express.Router();
  docs.use((_req: Request, res: Response, next) => {
    res.setHeader('Content-Security-Policy', GUIDE_CONTENT_SECURITY_POLICY);
    next();
  });
  docs.use('/games', staticFiles(path.join(docsDir, 'games')));
  docs.use('/videos', staticFiles(path.join(docsDir, 'videos')));
  docs.get('/icon.png', (_req: Request, res: Response) => res.sendFile(path.join(docsDir, 'icon.png')));
  docs.use((_req: Request, res: Response) => {
    res.status(404).send('Not found');
  });
  app.use(LOCAL_DOCS_PATH, docs);
}
