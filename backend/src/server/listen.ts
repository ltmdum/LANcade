import type { Express } from 'express';
import fs from 'fs';
import http from 'http';
import https from 'https';
import type { ServerContext } from './context.js';

/**
 * Load TLS key/cert pair if present.
 * @param keyPath Path to the key file.
 * @param certPath Path to the certificate file.
 * @returns TLS config or null when not available.
 */
function loadTlsConfig(keyPath: string, certPath: string): { key: Buffer; cert: Buffer } | null {
  try {
    const key = fs.readFileSync(keyPath);
    const cert = fs.readFileSync(certPath);
    return { key, cert };
  } catch {
    return null;
  }
}

/**
 * Serve the app over HTTP, or HTTPS when required, and print the three
 * startup lines once it listens. Exits when HTTPS is required but the
 * certificate files are missing.
 * @param app The Express app.
 * @param ctx The server's context.
 * @param bindAddress The address to listen on.
 * @returns The HTTP or HTTPS server.
 */
export function listen(app: Express, ctx: ServerContext, bindAddress: string): http.Server | https.Server {
  const { settings } = ctx;
  const tlsConfig = settings.httpsRequired ? loadTlsConfig(settings.httpsKeyPath, settings.httpsCertPath) : null;
  if (settings.httpsRequired && !tlsConfig) {
    console.error('HTTPS is required but certificate files were not found.');
    console.error(`Expected key: ${settings.httpsKeyPath}`);
    console.error(`Expected cert: ${settings.httpsCertPath}`);
    console.error('Generate a trusted LAN cert before starting the server.');
    process.exit(1);
  }

  const scheme = tlsConfig ? 'https' : 'http';
  const server = tlsConfig ? https.createServer(tlsConfig, app) : http.createServer(app);
  server.listen(settings.port, bindAddress, () => {
    // PORT 0 asks for any free port, so name the one the server got.
    const address = server.address();
    const base = `${scheme}://${bindAddress}:${typeof address === 'object' && address ? address.port : settings.port}`;
    console.log(`Listening on ${base}`);
    console.log(`Player URL: ${base}/p/${ctx.playerKey}`);
    console.log(`Game Master URL: ${base}/gm/${ctx.gameMasterRole.key()}`);
  });
  return server;
}
