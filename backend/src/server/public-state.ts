import type { GameMasterTakeoverState, EjectionNotice, MedalTally, PlayerInfo, LifecycleStage, StartPending } from '@lancade/shared';
import { gameRegistry, MEDAL_TALLY_KEY } from '../plugins/index.js';
import type { ServerContext } from './context.js';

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
  offlineHost: boolean;
}

/**
 * Build the public state payload for clients.
 * @param ctx The server's context.
 * @returns Public state snapshot.
 */
export function buildPublicState(ctx: ServerContext): PublicState {
  const { gameInstance, waitingPlayers, presence, gameMasterRole } = ctx;
  const games = gameRegistry.getEnabledGames();
  const currentGame = games[ctx.selectedGameId];
  const gameState = gameInstance
    ? (gameInstance.getState() as { players: PlayerInfo[]; round?: unknown; match?: unknown })
    : { players: [], round: {} };
  return {
    ...gameState,
    game: {
      id: ctx.selectedGameId,
      name: currentGame?.name || 'Unknown',
    },
    games: gameRegistry.listEnabledGames(),
    olympics: ctx.sessionStore.get<MedalTally>(MEDAL_TALLY_KEY) || undefined,
    pendingStart: ctx.pendingStart,
    lifecycleStage: gameInstance ? gameInstance.getLifecycleStage() : 'lobby',
    waitingPlayers: waitingPlayers.list(),
    inactivePlayerIds: presence.inactive(),
    offlinePlayerIds: presence.offline(),
    ejection: gameInstance ? waitingPlayers.ejection(gameInstance) : null,
    minPlayers: currentGame?.minPlayers ?? 1,
    takeover: gameMasterRole.state(gameNeedsGameMaster(ctx)),
    gameMasterId: gameMasterRole.playerId(),
    sessionId: ctx.sessionId,
    playerColours: ctx.playerColours.update(sessionPlayerIds(ctx)),
    joinPath: `/p/${ctx.playerKey}`,
    firstPlayerGameMaster: ctx.settings.firstPlayerGameMaster,
    offlineHost: ctx.settings.offlineHost,
  };
}

/**
 * Whether the game is at a point only the Game Master can move on from: outside a
 * round, or during one that someone is holding up.
 * @param ctx The server's context.
 * @returns True if the game needs a Game Master now.
 */
export function gameNeedsGameMaster(ctx: ServerContext): boolean {
  const stage = ctx.gameInstance ? ctx.gameInstance.getLifecycleStage() : 'lobby';
  return stage !== 'playing' || ctx.presence.inactive().length > 0;
}

/**
 * Everyone in the session: players and waiting players.
 * @param ctx The server's context.
 * @returns Player identifiers.
 */
function sessionPlayerIds(ctx: ServerContext): string[] {
  return [...ctx.playerStore.getPlayerIds(), ...ctx.waitingPlayers.list().map((player) => player.id)];
}

/**
 * Bring the inactive and offline players up to date.
 * @param ctx The server's context.
 * @returns True if anyone became, or stopped being, inactive or offline.
 */
export function trackPresence(ctx: ServerContext): boolean {
  return ctx.gameInstance ? ctx.presence.track(ctx.gameInstance, sessionPlayerIds(ctx)) : false;
}
