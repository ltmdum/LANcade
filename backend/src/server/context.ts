import type { Response } from 'express';
import type { StartPending } from '@lancade/shared';
import {
  createWaitingPlayers, createMedalRecorder, createPresence, createGameMasterRole, createEmptySessionReset,
  createPlayerColours, type BaseGame, type WaitingPlayers, type MedalRecorder, type Presence, type GameMasterRole,
  type EmptySessionReset, type PlayerColours,
} from '../plugins/index.js';
import { createPlayerStore, type PlayerStore } from '../shared/stores/player-store.js';
import { createSessionStore, type SessionStore } from '../shared/stores/session-store.js';
import { createRateLimiter, type RateLimiter } from '../shared/utils/rate-limiter.js';
import { createConnectionTracker, type ConnectionTracker } from '../shared/utils/connection-tracker.js';
import type { Clock, Timer } from '../shared/utils/clock.js';
import type { ServerSettings } from './settings.js';
import { randomKey } from './random-key.js';
import { broadcastState, endGameMasterConnection } from './event-stream.js';
import { enableDefaultGame, resetToDefaultGame } from './current-game.js';

/** Everything a running server holds: its settings, clock and session. */
export interface ServerContext {
  readonly settings: ServerSettings;
  /** Where the server, games and plugins read the time and set timers. */
  readonly clock: Clock;
  /** The key in the player link, the same for the life of the server. */
  readonly playerKey: string;
  readonly gameMasterRole: GameMasterRole;
  readonly playerStore: PlayerStore;
  readonly sessionStore: SessionStore;
  readonly presence: Presence;
  readonly medalRecorder: MedalRecorder;
  readonly playerColours: PlayerColours;
  readonly waitingPlayers: WaitingPlayers;
  /** Resets an empty session; null unless the first player becomes Game Master. */
  emptySessionReset: EmptySessionReset | null;
  readonly authRateLimiter: RateLimiter;
  /** Counts the open event streams per device. */
  readonly sseTracker: ConnectionTracker;
  /** Every open event stream. */
  readonly sseClients: Set<Response>;
  /** The Game Master page's event stream, if one is open. */
  currentGameMasterClient: Response | null;
  /** The game a fresh session starts with, or empty when no game is enabled. */
  readonly defaultGameId: string;
  selectedGameId: string;
  gameInstance: BaseGame | null;
  sessionId: string;
  /** The pre-round countdown, if one is running. */
  pendingStart: StartPending | null;
  pendingStartTimer: Timer | null;
  /** The take-over state last broadcast, so the sweep broadcasts only when it changes. */
  lastTakeover: string;
}

/**
 * Create a server's context with a fresh session on the default game.
 * @param settings The server's settings.
 * @param clock Where the server reads the time and sets timers.
 * @param defaultGameId The game a fresh session starts with, or empty.
 * @returns The context.
 */
export function createServerContext(settings: ServerSettings, clock: Clock, defaultGameId: string): ServerContext {
  const playerStore = createPlayerStore({ clock });
  const sessionStore = createSessionStore();
  const presence = createPresence({ clock });
  const medalRecorder = createMedalRecorder(sessionStore);
  const ctx: ServerContext = {
    settings,
    clock,
    playerKey: randomKey(settings.keyLength),
    gameMasterRole: createGameMasterRole({
      clock,
      newKey: () => randomKey(settings.keyLength),
      firstPlayerGameMaster: settings.firstPlayerGameMaster,
      onHandover: () => endGameMasterConnection(ctx),
    }),
    playerStore,
    sessionStore,
    presence,
    medalRecorder,
    playerColours: createPlayerColours(),
    waitingPlayers: createWaitingPlayers({
      playerStore,
      onChange: () => broadcastState(ctx),
      presence,
      onRenamed: medalRecorder.rename,
      isNameReserved: medalRecorder.hasMedals,
    }),
    emptySessionReset: null,
    authRateLimiter: createRateLimiter(10, 60_000, { clock }),
    sseTracker: createConnectionTracker(),
    sseClients: new Set<Response>(),
    currentGameMasterClient: null,
    defaultGameId,
    selectedGameId: defaultGameId,
    gameInstance: null,
    sessionId: randomKey(settings.keyLength),
    pendingStart: null,
    pendingStartTimer: null,
    lastTakeover: '',
  };
  enableDefaultGame(ctx);
  ctx.emptySessionReset = createSessionReset(ctx);
  return ctx;
}

/**
 * With no fixed Game Master, people come and go, so once everyone has left
 * the next person starts a fresh session.
 * @param ctx The server's context.
 * @returns The empty-session reset, or null when the server has a fixed Game Master.
 */
function createSessionReset(ctx: ServerContext): EmptySessionReset | null {
  if (!ctx.settings.firstPlayerGameMaster) return null;
  return createEmptySessionReset({
    clock: ctx.clock,
    afterMs: ctx.settings.resetWhenEmptyMs,
    session: {
      playerStore: ctx.playerStore,
      waitingPlayers: ctx.waitingPlayers,
      presence: ctx.presence,
      sessionStore: ctx.sessionStore,
      gameMasterRole: ctx.gameMasterRole,
      playerColours: ctx.playerColours,
    },
    onReset: () => resetToDefaultGame(ctx),
  });
}
