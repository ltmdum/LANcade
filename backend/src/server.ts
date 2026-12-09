import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import https from 'https';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import {
  gameRegistry, initializeGames, canSwitchGames, createWaitingPlayers, hasEnoughPlayers, createMedalRecorder, createPresence,
  createGameMasterRole, createEmptySessionReset, RESET_WHEN_EMPTY_AFTER_MS, MEDAL_TALLY_KEY, BaseGame,
  registerCatalogueRoute, createPlayerColours,
} from './plugins/index.js';
import { createPlayerStore, PlayerStore } from './shared/stores/player-store.js';
import { createSessionStore } from './shared/stores/session-store.js';
import type { GameMasterTakeoverState, EjectionNotice, MedalTally, PlayerInfo } from '@lancade/shared';
import { START_COUNTDOWN_TAIL_MS, type LifecycleStage, type StartPending } from '@lancade/shared';
import { createRateLimiter } from './shared/utils/rate-limiter.js';
import { resolveBindAddress } from './shared/utils/resolve-bind-addresses.js';
import { isPrivateIp } from './shared/utils/private-ip.js';
import { ROOT_STATIC_FILES } from './shared/utils/root-static-files.js';
import { validatePlayerName, validateCategory } from './shared/utils/input-validation.js';
import { createConnectionTracker } from './shared/utils/connection-tracker.js';
import { securityHeaders } from './shared/utils/security-headers.js';
import { registerWordReuseRoutes } from './shared/routes/word-reuse.js';
import { registerRoundRoutes } from './plugins/round-routes.js';
import { registerHeartbeatRoute } from './plugins/heartbeat-route.js';
import { registerTakeoverRoutes } from './plugins/takeover-routes.js';
import { classifyAccessKey, AccessLevel } from './shared/utils/access-key.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize games from config (will throw on invalid config)
initializeGames();

const EXPLICIT_HOST = process.env.HOST || null;
const PORT = parseInt(process.env.PORT || String(Math.floor(Math.random() * 101) + 3000), 10);
const HTTPS_REQUIRED = process.env.HTTPS_REQUIRED === 'true';
const HTTPS_KEY_PATH = process.env.HTTPS_KEY_PATH || path.join(__dirname, '..', '..', 'certs', 'lan-key.pem');
const HTTPS_CERT_PATH = process.env.HTTPS_CERT_PATH || path.join(__dirname, '..', '..', 'certs', 'lan-cert.pem');
const CLIENT_GRACE_MS = parseInt(process.env.CLIENT_GRACE_MS || '5000', 10);
const KEY_LENGTH = Math.max(6, parseInt(process.env.KEY_LENGTH || '8', 10));
const FIRST_PLAYER_GAME_MASTER = process.env.FIRST_PLAYER_GAME_MASTER === 'true';
const RESET_WHEN_EMPTY_MS = parseInt(process.env.RESET_WHEN_EMPTY_MS || String(RESET_WHEN_EMPTY_AFTER_MS), 10);

const KEY_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generate a random access key for embedding in invite URLs.
 * @param length Length of the key to generate.
 * @returns Random key string.
 */
function randomKey(length = KEY_LENGTH): string {
  const bytes = crypto.randomBytes(length);
  let value = '';
  for (let i = 0; i < length; i += 1) {
    value += KEY_CHARS[bytes[i] % KEY_CHARS.length];
  }
  return value;
}

const PLAYER_KEY = randomKey(KEY_LENGTH);
const gameMasterRole = createGameMasterRole({
  newKey: () => randomKey(KEY_LENGTH),
  firstPlayerGameMaster: FIRST_PLAYER_GAME_MASTER,
  onHandover: endGameMasterConnection,
});

/** The game a fresh session starts with, or empty when no game is enabled. */
const DEFAULT_GAME_ID = gameRegistry.getDefaultGameId() || '';

let selectedGameId = DEFAULT_GAME_ID;
let gameInstance: BaseGame | null = null;
const sseClients = new Set<Response>();
let currentGameMasterClient: Response | null = null;
const sseTracker = createConnectionTracker();
const authRateLimiter = createRateLimiter(10, 60_000);
const sharedPlayerStore = createPlayerStore();
const sharedSessionStore = createSessionStore();
const presence = createPresence();
const medalRecorder = createMedalRecorder(sharedSessionStore);
const playerColours = createPlayerColours();
const waitingPlayers = createWaitingPlayers({
  playerStore: sharedPlayerStore,
  onChange: broadcastState,
  presence,
  onRenamed: medalRecorder.rename,
  isNameReserved: medalRecorder.hasMedals,
});

let sessionId = randomKey(KEY_LENGTH);
let pendingStart: StartPending | null = null;
let pendingStartTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Cancel a pending pre-round countdown without broadcasting.
 */
function cancelPendingStart(): void {
  if (pendingStartTimer !== null) clearTimeout(pendingStartTimer);
  pendingStartTimer = null;
  pendingStart = null;
}

/**
 * Ensure a game instance is initialized for the given game id.
 * @param gameId Game identifier to load.
 * @returns True when a game instance is active.
 */
function ensureGame(gameId: string): boolean {
  const definition = gameRegistry.getGame(gameId);
  if (!definition) {
    return false;
  }
  if (gameInstance && typeof gameInstance.dispose === 'function') {
    gameInstance.dispose();
  }
  selectedGameId = gameId;
  gameInstance = definition.factory({
    clientGraceMs: CLIENT_GRACE_MS,
    onStateChange: broadcastState,
    playerStore: sharedPlayerStore,
    sessionStore: sharedSessionStore,
  });
  return true;
}

/**
 * Activate the default game if needed.
 */
function enableDefaultGame(): void {
  if (!ensureGame(selectedGameId)) {
    selectedGameId = DEFAULT_GAME_ID;
    if (selectedGameId) {
      ensureGame(selectedGameId);
    }
  }
}

enableDefaultGame();

/**
 * Finish resetting the session, as if the server had just started: back to
 * the default game, with a new session id. The player link stays the same.
 */
function resetToDefaultGame(): void {
  cancelPendingStart();
  selectedGameId = DEFAULT_GAME_ID;
  enableDefaultGame();
  sessionId = randomKey(KEY_LENGTH);
  console.log('Nobody was connected, so the session was reset.');
}

// With no fixed Game Master, people come and go, so once everyone has left
// the next person starts a fresh session.
const emptySessionReset = FIRST_PLAYER_GAME_MASTER
  ? createEmptySessionReset({
    afterMs: RESET_WHEN_EMPTY_MS,
    session: { playerStore: sharedPlayerStore, waitingPlayers, presence, sessionStore: sharedSessionStore, gameMasterRole, playerColours },
    onReset: resetToDefaultGame,
  })
  : null;

/**
 * Load TLS key/cert pair if present.
 * @returns TLS config or null when not available.
 */
function loadTlsConfig(): { key: Buffer; cert: Buffer } | null {
  try {
    const key = fs.readFileSync(HTTPS_KEY_PATH);
    const cert = fs.readFileSync(HTTPS_CERT_PATH);
    return { key, cert };
  } catch {
    return null;
  }
}

/**
 * Score a network interface entry so the most likely user-facing LAN
 * address sorts first. Higher score = more likely to be the right one.
 * @param name OS interface name (e.g. "wlan0", "eth0", "docker0").
 * @param address IPv4 address string.
 * @returns Numeric score.
 */
function scoreLanInterface(name: string, address: string): number {
  const lower = name.toLowerCase();
  let score = 0;

  // Prefer WiFi interfaces (most common for mobile / laptop)
  if (/^(wlan|wlp|wi-?fi|en0$)/.test(lower)) score += 40;
  // Ethernet is good too
  else if (/^(eth|enp|en[1-9])/.test(lower)) score += 30;

  // Deprioritize virtual / container / VPN interfaces
  if (/^(docker|br-|veth|virbr|tun|tap|wg|tailscale|zt)/.test(lower)) score -= 50;

  // 192.168.x.x is overwhelmingly the most common home network range
  if (address.startsWith('192.168.')) score += 20;
  // 10.x.x.x is often VPN / mobile hotspot / enterprise
  else if (address.startsWith('10.')) score += 5;

  // Addresses ending in .1 are typically gateways or hotspot hosts
  if (address.endsWith('.1')) score -= 15;

  return score;
}

/**
 * Get all LAN IPv4 addresses for this host, sorted so the most likely
 * user-facing address is first.
 * @returns Array of LAN IP addresses.
 */
function getLanAddresses(): string[] {
  const interfaces = os.networkInterfaces();
  const entries: { name: string; address: string; score: number }[] = [];
  for (const [name, ifaceEntries] of Object.entries(interfaces)) {
    for (const entry of ifaceEntries || []) {
      if (entry.family !== 'IPv4' || entry.internal) {
        continue;
      }
      if (isPrivateIp(entry.address)) {
        entries.push({
          name,
          address: entry.address,
          score: scoreLanInterface(name, entry.address),
        });
      }
    }
  }
  entries.sort((a, b) => b.score - a.score);
  return Array.from(new Set(entries.map((e) => e.address)));
}

/**
 * Count the number of leading 1-bits in a dotted-decimal netmask.
 * @param netmask Dotted-decimal netmask (e.g. "255.255.255.0").
 * @returns CIDR prefix length (e.g. 24), or 0 if invalid.
 */
function netmaskToCidr(netmask: string): number {
  const parts = netmask.split('.').map(Number);
  if (parts.length !== 4) return 0;
  let bits = 0;
  for (const octet of parts) {
    bits += (octet >>> 0).toString(2).split('1').length - 1;
  }
  return bits;
}

/**
 * Warn if any private interface is on a suspiciously large subnet.
 * Home networks are typically /24 (254 hosts). Subnets larger than /22
 * (~1022 hosts) suggest a public, shared, or enterprise network where
 * untrusted devices may be present.
 */
function warnIfUntrustedNetwork(): void {
  const interfaces = os.networkInterfaces();
  for (const [name, ifaceEntries] of Object.entries(interfaces)) {
    for (const entry of ifaceEntries || []) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      if (!isPrivateIp(entry.address)) continue;

      const cidr = netmaskToCidr(entry.netmask);
      if (cidr > 0 && cidr < 22) {
        console.warn(
          `WARNING: Interface ${name} (${entry.address}/${cidr}) is on a large subnet.`
        );
        console.warn(
          'This may indicate a public or shared network. Ensure you trust all devices on this network.'
        );
      }
    }
  }
}

/**
 * Classify the access key carried on a request (query string first, body second).
 * @param req Express request.
 * @returns Access level the key grants, or null when missing or unknown.
 */
function classifyRequest(req: Request): AccessLevel | null {
  return classifyAccessKey(requestKey(req), gameMasterRole.key(), PLAYER_KEY);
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
function requestPage(req: Request): string {
  return typeof req.query.page === 'string' ? req.query.page : '';
}

/**
 * Where to send someone using a Game Master link that was retired when another
 * player took over as Game Master.
 * @returns The player link, saying who the Game Master is now.
 */
function playerUrlAfterHandover(): string {
  return `/p/${PLAYER_KEY}?newGameMaster=${encodeURIComponent(gameMasterRole.lastHandover() ?? '')}`;
}

/**
 * Answer a request that uses a retired Game Master key by pointing it at the
 * player link, rather than treating it as a failed access attempt.
 * @param req Express request.
 * @param res Express response.
 * @returns True if the key was retired and the response was sent.
 */
function rejectIfHandedOver(req: Request, res: Response): boolean {
  const key = requestKey(req);
  if (!key || !gameMasterRole.isRetired(key)) return false;
  res.status(410).json({ error: 'game_master_handed_over', playerUrl: playerUrlAfterHandover() });
  return true;
}

/**
 * Tell the Game Master's page, if it is still open, that another player has taken
 * over, then close its live connection so the Game Master slot is free.
 */
function endGameMasterConnection(): void {
  const client = currentGameMasterClient;
  if (!client) return;
  try {
    client.write(`event: handover\ndata: ${JSON.stringify({ playerUrl: playerUrlAfterHandover() })}\n\n`);
    client.end();
  } catch {
    // The connection is already gone.
  }
  removeSseClient(client);
}

interface PublicState {
  players: PlayerInfo[];
  round?: unknown;
  match?: unknown;
  game: { id: string; name: string };
  games: { id: string; name: string }[];
  olympics?: MedalTally;
  pendingStart: StartPending | null;
  lifecycleStage: LifecycleStage;
  waitingPlayers: PlayerInfo[];
  inactivePlayerIds: string[];
  offlinePlayerIds: string[];
  ejection: EjectionNotice | null;
  minPlayers: number;
  takeover: GameMasterTakeoverState;
  gameMasterId: string | null;
  sessionId: string;
  playerColours: Record<string, number>;
  joinPath: string;
  firstPlayerGameMaster: boolean;
}

/**
 * Build the public state payload for clients.
 * @returns Public state snapshot.
 */
function buildPublicState(): PublicState {
  const games = gameRegistry.getEnabledGames();
  const currentGame = games[selectedGameId];
  const gameState = gameInstance
    ? (gameInstance.getState() as { players: PlayerInfo[]; round?: unknown; match?: unknown })
    : { players: [], round: {} };
  return {
    ...gameState,
    game: {
      id: selectedGameId,
      name: currentGame?.name || 'Unknown',
    },
    games: gameRegistry.listEnabledGames(),
    olympics: sharedSessionStore.get<MedalTally>(MEDAL_TALLY_KEY) || undefined,
    pendingStart,
    lifecycleStage: gameInstance ? gameInstance.getLifecycleStage() : 'lobby',
    waitingPlayers: waitingPlayers.list(),
    inactivePlayerIds: presence.inactive(),
    offlinePlayerIds: presence.offline(),
    ejection: gameInstance ? waitingPlayers.ejection(gameInstance) : null,
    minPlayers: currentGame?.minPlayers ?? 1,
    takeover: gameMasterRole.state(gameNeedsGameMaster()),
    gameMasterId: gameMasterRole.playerId(),
    sessionId,
    playerColours: playerColours.update(sessionPlayerIds()),
    joinPath: `/p/${PLAYER_KEY}`,
    firstPlayerGameMaster: FIRST_PLAYER_GAME_MASTER,
  };
}

/**
 * Whether the game is at a point only the Game Master can move on from: outside a
 * round, or during one that someone is holding up.
 * @returns True if the game needs a Game Master now.
 */
function gameNeedsGameMaster(): boolean {
  const stage = gameInstance ? gameInstance.getLifecycleStage() : 'lobby';
  return stage !== 'playing' || presence.inactive().length > 0;
}

/**
 * Everyone in the session: players and waiting players.
 * @returns Player identifiers.
 */
function sessionPlayerIds(): string[] {
  return [...sharedPlayerStore.getPlayerIds(), ...waitingPlayers.list().map((player) => player.id)];
}

/**
 * Bring the inactive and offline players up to date.
 * @returns True if anyone became, or stopped being, inactive or offline.
 */
function trackPresence(): boolean {
  return gameInstance ? presence.track(gameInstance, sessionPlayerIds()) : false;
}

let lastTakeover = '';

// Reset an empty session, mark players inactive or offline, offer and grant take-overs on time,
// broadcasting only when something changed.
setInterval(() => {
  emptySessionReset?.tick(sseClients.size);
  const presenceChanged = trackPresence();
  const handedOver = gameMasterRole.tick();
  const takeover = JSON.stringify(gameMasterRole.state(gameNeedsGameMaster()));
  if (presenceChanged || handedOver || takeover !== lastTakeover) broadcastState();
}, 1000).unref();

/**
 * Broadcast the latest state to all SSE clients.
 */
function broadcastState(): void {
  if (gameInstance) medalRecorder.record(gameInstance);
  trackPresence();
  const state = buildPublicState();
  lastTakeover = JSON.stringify(state.takeover);
  const payload = JSON.stringify(state);
  for (const client of sseClients) {
    try {
      client.write(`event: state\ndata: ${payload}\n\n`);
    } catch {
      removeSseClient(client);
    }
  }
  queueMicrotask(admitWaitingPlayers);
}

/**
 * Admit waiting players if the round they were waiting for has ended. Runs
 * after the broadcast, so never in the middle of a game's own state change.
 */
function admitWaitingPlayers(): void {
  if (gameInstance) waitingPlayers.admit(gameInstance);
}

/**
 * Remove an SSE client and update the connection tracker.
 * @param client The SSE response object to remove.
 */
function removeSseClient(client: Response): void {
  if (!sseClients.has(client)) return;
  const ip = (client as Response & { sseIp?: string }).sseIp || 'unknown';
  sseClients.delete(client);
  sseTracker.remove(ip);
  if ((client as Response & { isGameMaster?: boolean }).isGameMaster && currentGameMasterClient === client) {
    currentGameMasterClient = null;
    gameMasterRole.disconnect((client as Response & { gameMasterPage?: string }).gameMasterPage ?? '');
  }
}

// Create Express app
const app = express();
app.use(express.json({ limit: '10kb' }));

// Security headers
app.use(securityHeaders(HTTPS_REQUIRED));

// Reject requests from non-private IPs
app.use((req: Request, res: Response, next: NextFunction) => {
  if (!isPrivateIp(req.socket.remoteAddress)) {
    res.status(403).send('LAN access only');
    return;
  }
  next();
});

/**
 * Check rate limit for a client IP. If blocked, sends a 429 response.
 * @param req Express request.
 * @param res Express response.
 * @returns True if the request is blocked and a response was sent.
 */
function isRateLimited(req: Request, res: Response): boolean {
  const ip = req.socket.remoteAddress || 'unknown';
  const remaining = authRateLimiter.isBlocked(ip);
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
 * @param req Express request.
 */
function recordAuthFailure(req: Request): void {
  const ip = req.socket.remoteAddress || 'unknown';
  const justBlocked = authRateLimiter.recordFailure(ip);
  if (justBlocked) {
    console.warn(`Rate limit: ${ip} blocked for 60s after 10 failed attempts`);
  }
}

/**
 * Get the active game instance or send a 503 response.
 * @param res Express response (used to send 503 if no game is active).
 * @returns The game instance, or null if a 503 was sent.
 */
function getGameInstance(res: Response): BaseGame | null {
  if (!gameInstance) {
    res.status(503).json({ error: 'no_game_active' });
    return null;
  }
  return gameInstance;
}

/**
 * Reject a request whose key is missing or invalid for the required level.
 * Records an auth failure for rate-limiting and sends an Unauthorized response.
 * @param req Express request.
 * @param res Express response.
 * @param required Required access level ('player' allows Game Master too).
 * @returns True if the request was rejected (response already sent).
 */
function rejectIfUnauthorized(
  req: Request,
  res: Response,
  required: AccessLevel,
): boolean {
  if (isRateLimited(req, res)) return true;
  if (rejectIfHandedOver(req, res)) return true;
  const level = classifyRequest(req);
  if (!level || (required === 'gameMaster' && level !== 'gameMaster')) {
    recordAuthFailure(req);
    res.status(401).json({ error: 'unauthorized' });
    return true;
  }
  return false;
}

/**
 * Reject a request unless it carries a player or Game Master key.
 * @param req Express request.
 * @param res Express response.
 * @returns True if the request was rejected (response already sent).
 */
function rejectUnlessPlayer(req: Request, res: Response): boolean {
  return rejectIfUnauthorized(req, res, 'player');
}

/**
 * Reject a request unless it carries the Game Master key.
 * @param req Express request.
 * @param res Express response.
 * @returns True if the request was rejected (response already sent).
 */
function rejectUnlessGameMaster(req: Request, res: Response): boolean {
  return rejectIfUnauthorized(req, res, 'gameMaster');
}

// Health check
app.get('/health', (req: Request, res: Response) => {
  res.json({ ok: true });
});

// API routes
app.get('/api/state', (req: Request, res: Response) => {
  if (rejectIfUnauthorized(req, res, 'player')) return;
  if (classifyRequest(req) === 'gameMaster' && !gameMasterRole.canConnect(requestPage(req))) {
    res.status(409).json({ error: 'game_master_already_connected', message: 'Only one Game Master can connect at a time.' });
    return;
  }
  res.json(buildPublicState());
});

app.get('/api/games', (req: Request, res: Response) => {
  if (rejectIfUnauthorized(req, res, 'player')) return;
  res.json({
    selectedGameId,
    games: gameRegistry.listEnabledGames(),
  });
});

app.get('/api/events', (req: Request, res: Response) => {
  if (isRateLimited(req, res)) return;
  if (rejectIfHandedOver(req, res)) return;
  const accessLevel = classifyRequest(req);
  if (!accessLevel) {
    recordAuthFailure(req);
    res.status(401).send('Unauthorized');
    return;
  }

  const page = requestPage(req);
  if (accessLevel === 'gameMaster' && !gameMasterRole.canConnect(page)) {
    res.status(409).json({ error: 'game_master_already_connected', message: 'Only one Game Master can connect at a time. The current Game Master must disconnect first.' });
    return;
  }

  const clientIp = req.socket.remoteAddress || 'unknown';
  const connectResult = sseTracker.canConnect(clientIp);
  if (!connectResult.allowed) {
    const status = connectResult.reason === 'server_busy' ? 503 : 429;
    res.status(status).json({ error: connectResult.reason });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.write('\n');

  (res as Response & { sseIp?: string }).sseIp = clientIp;
  if (accessLevel === 'gameMaster') {
    // The Game Master's own page reconnecting, or another once the Game Master went quiet: drop the stale connection.
    if (currentGameMasterClient) {
      currentGameMasterClient.end();
      removeSseClient(currentGameMasterClient);
    }
    (res as Response & { isGameMaster?: boolean; gameMasterPage?: string }).isGameMaster = true;
    (res as Response & { gameMasterPage?: string }).gameMasterPage = page;
    currentGameMasterClient = res;
    gameMasterRole.connect(page);
  }
  sseClients.add(res);
  sseTracker.add(clientIp);

  const payload = JSON.stringify(buildPublicState());
  res.write(`event: state\ndata: ${payload}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(':heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
      removeSseClient(res);
    }
  }, 30_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    removeSseClient(res);
  });
});

app.post('/api/players/join', (req: Request, res: Response) => {
  if (rejectIfUnauthorized(req, res, 'player')) return;
  const payload = req.body;

  const game = getGameInstance(res);
  if (!game) return;

  const nameCheck = validatePlayerName(payload.name);
  if (!nameCheck.ok) {
    res.status(400).json({ error: nameCheck.reason });
    return;
  }

  const result = waitingPlayers.join(
    game,
    {
      name: nameCheck.value,
      playerId: typeof payload.playerId === 'string' ? payload.playerId : undefined,
    },
    gameRegistry.getGame(selectedGameId)?.maxPlayers
  );

  if (!result.ok) {
    const status = result.error === 'name_taken' ? 409 : 400;
    res.status(status).json({ error: result.error });
    return;
  }

  res.json({ playerId: result.playerId, name: result.name, waiting: result.waiting });
});

registerCatalogueRoute(app, {
  getGames: () => Object.values(gameRegistry.getEnabledGames()),
  rejectUnlessPlayer,
});

registerHeartbeatRoute(app, {
  presence,
  gameMasterRole,
  onGameMasterChange: broadcastState,
  rejectUnlessPlayer,
  isGameMaster: (req) => classifyRequest(req) === 'gameMaster',
});

registerTakeoverRoutes(app, {
  gameMasterRole,
  playerStore: sharedPlayerStore,
  onChange: broadcastState,
  rejectUnlessPlayer,
  rejectUnlessGameMaster,
});

registerRoundRoutes(app, {
  getGame: () => gameInstance,
  playerStore: sharedPlayerStore,
  rejectUnlessPlayer,
  isGameMaster: (req) => classifyRequest(req) === 'gameMaster',
});

app.post('/api/game-master/start', (req: Request, res: Response) => {
  if (rejectIfUnauthorized(req, res, 'gameMaster')) return;

  const game = getGameInstance(res);
  if (!game) return;

  const payload = req.body;
  const durationMs = parseInt(payload.durationMs, 10);
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    res.status(400).json({ error: 'invalid_duration' });
    return;
  }

  const definition = gameRegistry.getGame(selectedGameId);
  const enoughPlayers = () => hasEnoughPlayers(sharedPlayerStore.getPlayerIds().length, definition?.minPlayers);
  if (!enoughPlayers()) {
    res.status(409).json({ error: 'not_enough_players' });
    return;
  }
  const countdownMs = definition?.startCountdownMs ?? 0;

  if (countdownMs > 0) {
    cancelPendingStart();
    const now = Date.now();
    pendingStart = { startedAt: now, startsAt: now + countdownMs + START_COUNTDOWN_TAIL_MS };
    pendingStartTimer = setTimeout(() => {
      pendingStartTimer = null;
      pendingStart = null;
      // Someone may have been ejected during the countdown.
      if (enoughPlayers()) game.startRound(durationMs);
      else broadcastState();
    }, countdownMs + START_COUNTDOWN_TAIL_MS);
  } else {
    cancelPendingStart();
    game.startRound(durationMs);
  }

  broadcastState();
  res.json({ ok: true });
});

app.post('/api/game-master/category', (req: Request, res: Response) => {
  if (rejectIfUnauthorized(req, res, 'gameMaster')) return;

  const game = getGameInstance(res);
  if (!game) return;

  const payload = req.body;
  let result: { ok: boolean; reason?: string };

  if (payload && Array.isArray(payload.categories)) {
    if (typeof game.selectCategories !== 'function') {
      res.status(400).json({ error: 'invalid_request' });
      return;
    }
    result = game.selectCategories(payload.categories);
  } else if (payload && payload.random && typeof game.selectRandomCategories === 'function') {
    result = game.selectRandomCategories(payload.count);
  } else if (payload && payload.random && typeof game.selectRandomCategory === 'function') {
    result = game.selectRandomCategory();
  } else if (payload && payload.addCustom && typeof game.addCategory === 'function') {
    const catCheck = validateCategory(payload.addCustom);
    if (!catCheck.ok) {
      res.status(400).json({ error: catCheck.reason });
      return;
    }
    result = game.addCategory(catCheck.value);
  } else if (typeof game.selectCategory === 'function') {
    result = game.selectCategory(payload.category);
  } else {
    res.status(400).json({ error: 'invalid_request' });
    return;
  }

  if (!result.ok) {
    res.status(400).json(result);
    return;
  }

  res.json(result);
});

app.post('/api/game-master/game', (req: Request, res: Response) => {
  if (rejectIfUnauthorized(req, res, 'gameMaster')) return;

  const payload = req.body;
  const gameId = payload.gameId;
  if (!gameRegistry.isEnabled(gameId)) {
    res.status(400).json({ error: 'unknown_game' });
    return;
  }

  if (!canSwitchGames(gameInstance)) {
    res.status(409).json({ error: 'round_active' });
    return;
  }

  cancelPendingStart();
  ensureGame(gameId);
  broadcastState();
  res.json({ ok: true, selectedGameId: gameId });
});

app.post('/api/game-master/eject', (req: Request, res: Response) => {
  if (rejectIfUnauthorized(req, res, 'gameMaster')) return;

  const payload = req.body;
  const playerId = payload.playerId;
  if (!playerId || typeof playerId !== 'string') {
    res.status(400).json({ error: 'invalid_player' });
    return;
  }

  const game = getGameInstance(res);
  if (!game) return;

  const outcome = waitingPlayers.eject(game, playerId, gameRegistry.getGame(selectedGameId)?.minPlayers);
  if (!outcome.ok) {
    res.status(outcome.error === 'player_not_found' ? 404 : 409).json({ error: outcome.error });
    return;
  }

  res.json({ ok: true });
});

app.post('/api/game-master/end', (req: Request, res: Response) => {
  if (rejectIfUnauthorized(req, res, 'gameMaster')) return;

  const game = getGameInstance(res);
  if (!game) return;

  if (typeof game.endGame !== 'function') {
    res.status(400).json({ error: 'not_supported' });
    return;
  }

  const result = game.endGame();
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }

  res.json({ ok: true });
});

registerWordReuseRoutes(app, {
  sessionStore: sharedSessionStore,
  rejectUnlessGameMaster,
});

app.post('/api/game-master/settings', (req: Request, res: Response) => {
  if (rejectIfUnauthorized(req, res, 'gameMaster')) return;

  const game = getGameInstance(res);
  if (!game) return;

  if (typeof game.updateSettings !== 'function') {
    res.status(400).json({ error: 'not_supported' });
    return;
  }

  const payload = req.body;
  if (!payload || typeof payload.settings !== 'object' || payload.settings === null) {
    res.status(400).json({ error: 'invalid_request' });
    return;
  }

  const result = game.updateSettings(payload.settings);
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }

  res.json({ ok: true });
});

// Serve static files from frontend build in production
const frontendDistPath =
  process.env.STATIC_DIR ||              // ← mobile bridge sets this
  path.join(__dirname, '..', '..', 'frontend', 'dist');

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
    if (isRateLimited(req, res)) return;
    if (!classifyAccessKey(req.params.key, gameMasterRole.key(), PLAYER_KEY)) {
      recordAuthFailure(req);
    }
    serveSpa(req, res);
  });

  // Game Master invite link
  app.get('/gm/:key', (req: Request, res: Response) => {
    if (isRateLimited(req, res)) return;
    if (gameMasterRole.isRetired(req.params.key)) {
      res.redirect(playerUrlAfterHandover());
      return;
    }
    if (classifyAccessKey(req.params.key, gameMasterRole.key(), PLAYER_KEY) !== 'gameMaster') {
      recordAuthFailure(req);
    }
    serveSpa(req, res);
  });
}

// Anything else is treated as a probe / bad URL: rate-limited and 404.
app.use((req: Request, res: Response) => {
  if (req.path.startsWith('/api/')) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  if (isRateLimited(req, res)) return;
  recordAuthFailure(req);
  res.status(404).send('Not found');
});

// Global error handler — catches unhandled route errors and returns
// a generic JSON response without leaking stack traces or file paths.
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'internal_error' });
});

// Create server
const tlsConfig = HTTPS_REQUIRED ? loadTlsConfig() : null;
if (HTTPS_REQUIRED && !tlsConfig) {
  console.error('HTTPS is required but certificate files were not found.');
  console.error(`Expected key: ${HTTPS_KEY_PATH}`);
  console.error(`Expected cert: ${HTTPS_CERT_PATH}`);
  console.error('Generate a trusted LAN cert before starting the server.');
  process.exit(1);
}

/**
 * Create an HTTP or HTTPS server for the Express app.
 * @returns Node http/https server instance.
 */
function createServer(): http.Server | https.Server {
  return tlsConfig
    ? https.createServer(tlsConfig, app)
    : http.createServer(app);
}

warnIfUntrustedNetwork();

// Resolve which address to bind to
const bindAddress = resolveBindAddress(EXPLICIT_HOST, getLanAddresses());

const scheme = tlsConfig ? 'https' : 'http';
const server = createServer();
server.listen(PORT, bindAddress, () => {
  const base = `${scheme}://${bindAddress}:${PORT}`;
  console.log(`Listening on ${base}`);
  console.log(`Player URL: ${base}/p/${PLAYER_KEY}`);
  console.log(`Game Master URL: ${base}/gm/${gameMasterRole.key()}`);
});
