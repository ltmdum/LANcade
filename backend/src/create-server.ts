import express, { Express, Request, Response, NextFunction } from 'express';
import type http from 'http';
import type https from 'https';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { gameRegistry, initializeGames } from './plugins/index.js';
import { resolveBindAddress } from './shared/utils/resolve-bind-addresses.js';
import { chooseLanAddresses } from './shared/utils/lan-addresses.js';
import { isLanAddress } from './shared/utils/lan-address.js';
import { securityHeaders } from './shared/utils/security-headers.js';
import { jsonBody } from './shared/utils/json-body.js';
import type { Clock } from './shared/utils/clock.js';
import { readServerSettings, type ServerSettings } from './server/settings.js';
import { createServerContext } from './server/context.js';
import { warnIfUntrustedNetwork } from './server/network.js';
import { registerSessionRoutes } from './server/session-routes.js';
import { registerGameMasterRoutes } from './server/game-master-routes.js';
import { registerPageRoutes, registerFallbacks } from './server/page-routes.js';
import { startSweep } from './server/event-stream.js';
import { listen } from './server/listen.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** What a host passes in to build a server. */
export interface ServerOptions {
  /** Where the server, games and plugins read the time and set timers. */
  clock: Clock;
  /**
   * Add routes ahead of the static files and the not-found answer, as the
   * test server adds its clock route.
   * @param app Express app to register the routes on.
   */
  extraRoutes?: (app: Express) => void;
}

/**
 * Build the LANcade server from the environment, with a fresh session, and
 * start it listening. It prints the three startup lines once it listens.
 * @param options The clock, and any extra routes.
 * @returns The HTTP or HTTPS server.
 */
export function createServer(options: ServerOptions): http.Server | https.Server {
  // Initialize games from config (will throw on invalid config)
  initializeGames();
  const settings = readServerSettings(process.env, path.join(__dirname, '..', '..'));
  const ctx = createServerContext(settings, options.clock, gameRegistry.getDefaultGameId() || '');

  warnIfUntrustedNetwork();
  const bindAddress = resolveBindAddress(settings.explicitHost, chooseLanAddresses(os.networkInterfaces()));

  const app = createApp(settings);
  registerSessionRoutes(app, ctx);
  registerGameMasterRoutes(app, ctx);
  options.extraRoutes?.(app);
  registerPageRoutes(app, ctx);
  registerFallbacks(app, ctx);

  const server = listen(app, ctx, bindAddress);
  const sweep = startSweep(ctx);
  server.on('close', () => sweep.cancel());
  return server;
}

/**
 * Create the Express app with the middleware every request passes through:
 * the security headers, the JSON body, and refusing anyone off the LAN.
 * @param settings The server's settings.
 * @returns The Express app.
 */
function createApp(settings: ServerSettings): Express {
  const app = express();
  // No ETags on JSON and text; static files keep theirs.
  app.set('etag', false);

  // Security headers, first so a refused body gets them too; on an offline host, videos
  // and stills come only from here.
  app.use(securityHeaders(settings.httpsRequired, settings.offlineHost));
  app.use(jsonBody());

  // Reject requests from outside the LAN
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (!isLanAddress(req.socket.remoteAddress)) {
      res.status(403).send('LAN access only');
      return;
    }
    next();
  });
  return app;
}
