import path from 'path';
import { RESET_WHEN_EMPTY_AFTER_MS } from '../plugins/empty-session-reset.js';

/** The server's settings, read from the environment once at startup. */
export interface ServerSettings {
  /** `HOST`: the address to listen on, or null to pick the LAN address. */
  explicitHost: string | null;
  /** `PORT`, or a random port from 3000 to 3100. */
  port: number;
  httpsRequired: boolean;
  httpsKeyPath: string;
  httpsCertPath: string;
  /** `CLIENT_GRACE_MS`: how long timed games wait for late finishes. */
  clientGraceMs: number;
  /** `KEY_LENGTH`: the length of the access keys, at least 6. */
  keyLength: number;
  /** `FIRST_PLAYER_GAME_MASTER`: the first player to join becomes Game Master. */
  firstPlayerGameMaster: boolean;
  /** `RESET_WHEN_EMPTY_MS`: how long the server must be empty before the session resets. */
  resetWhenEmptyMs: number;
  /** `OFFLINE_HOST`: the network has no internet, so the server serves the guides and videos. */
  offlineHost: boolean;
  /** `STATIC_DIR`: the built frontend. */
  staticDir: string;
  /** `DOCS_DIR`: the full guides and demo videos an offline host serves. */
  docsDir: string;
}

/**
 * Read the server's settings from the environment.
 * @param env The environment variables.
 * @param rootDir The repository's root folder, for the default paths.
 * @returns The settings.
 */
export function readServerSettings(env: NodeJS.ProcessEnv, rootDir: string): ServerSettings {
  return {
    explicitHost: env.HOST || null,
    port: parseInt(env.PORT || String(Math.floor(Math.random() * 101) + 3000), 10),
    httpsRequired: env.HTTPS_REQUIRED === 'true',
    httpsKeyPath: env.HTTPS_KEY_PATH || path.join(rootDir, 'certs', 'lan-key.pem'),
    httpsCertPath: env.HTTPS_CERT_PATH || path.join(rootDir, 'certs', 'lan-cert.pem'),
    clientGraceMs: parseInt(env.CLIENT_GRACE_MS || '5000', 10),
    keyLength: Math.max(6, parseInt(env.KEY_LENGTH || '8', 10)),
    firstPlayerGameMaster: env.FIRST_PLAYER_GAME_MASTER === 'true',
    resetWhenEmptyMs: parseInt(env.RESET_WHEN_EMPTY_MS || String(RESET_WHEN_EMPTY_AFTER_MS), 10),
    offlineHost: env.OFFLINE_HOST === 'true',
    staticDir: env.STATIC_DIR || path.join(rootDir, 'frontend', 'dist'),
    docsDir: env.DOCS_DIR || path.join(rootDir, 'docs'),
  };
}
