import crypto from 'crypto';
import { ANSWER_WITHIN_MS, type GameMasterTakeoverState, type PlayerInfo } from '@lancade/shared';
import { OFFLINE_AFTER_MS } from './presence.js';
import { realClock, type Clock } from '../shared/utils/clock.js';

/** How long the Game Master must have been away before players may ask to take over. */
export const TAKEOVER_AFTER_MS = 20_000;

/** The outcome of asking to take over. */
export type TakeoverRequestOutcome =
  | { ok: true; token: string }
  | { ok: false; error: 'game_master_online' | 'already_requested' };

/**
 * Who holds the Game Master role, and how a player takes it over when the Game Master
 * may be offline. Players may ask once the Game Master has been away for
 * TAKEOVER_AFTER_MS; the first to ask is put to the Game Master, and becomes Game Master
 * if the Game Master accepts or doesn't answer within ANSWER_WITHIN_MS. The Game Master
 * key then changes, so the old Game Master link stops working and nobody can push
 * the new Game Master out.
 */
export interface GameMasterRole {
  /**
   * The current Game Master key.
   * @returns Game Master key.
   */
  key(): string;

  /**
   * Whether a key was the Game Master key before a take-over.
   * @param key Key to check.
   * @returns True for a retired Game Master key.
   */
  isRetired(key: string): boolean;

  /**
   * Record a heartbeat from a Game Master page.
   * @param pageId The page's id, which it chose when it loaded.
   * @param playerId The player the Game Master plays as, or undefined while they only watch.
   * @returns True if that changed which player is the Game Master.
   */
  heartbeat(pageId: string, playerId?: string): boolean;

  /**
   * Which player is the Game Master, as their page last said.
   * @returns Their player ID, or null while they only watch or before their page says.
   */
  playerId(): string | null;

  /**
   * Whether a Game Master page may open the Game Master's live connection. There is
   * only ever one: the same page may always replace its own (stale)
   * connection, but another page only once the holder has been silent for
   * OFFLINE_AFTER_MS, so nobody can push out a Game Master who is still there.
   * @param pageId The page's id.
   * @returns True if it may connect.
   */
  canConnect(pageId: string): boolean;

  /**
   * Record that a Game Master page now holds the Game Master's live connection.
   * @param pageId The page's id.
   */
  connect(pageId: string): void;

  /**
   * Record that a Game Master page's live connection has closed.
   * @param pageId The page's id.
   */
  disconnect(pageId: string): void;

  /**
   * Ask to take over as Game Master. With nobody to ask (first-player Game Master on and
   * no Game Master yet), the role is granted straight away.
   * @param player The current player asking.
   * @returns A one-time token to claim the Game Master key with once granted, or why not.
   */
  request(player: PlayerInfo): TakeoverRequestOutcome;

  /**
   * The Game Master's answer to the pending request.
   * @param accept Whether the Game Master agrees to hand over.
   * @returns False if nobody has asked.
   */
  answer(accept: boolean): boolean;

  /**
   * Grant a request the Game Master hasn't answered in time. Call about once a second.
   * @returns True if the role was just handed over.
   */
  tick(): boolean;

  /**
   * Swap a granted request's token for the new Game Master key. Works once.
   * @param token The token returned by the request.
   * @returns The new Game Master key, or not ok.
   */
  claim(token: string): { ok: true; key: string } | { ok: false };

  /**
   * The take-over state everyone sees.
   * @param gameNeedsGameMaster Whether the game is at a point only the Game Master can move on from.
   * @returns Take-over state.
   */
  state(gameNeedsGameMaster: boolean): GameMasterTakeoverState;

  /**
   * Who took over most recently.
   * @returns Their name, or null if nobody has.
   */
  lastHandover(): string | null;

  /**
   * Start again as if the server had just started: nobody has been Game Master,
   * so the next player to ask becomes Game Master straight away. The Game Master
   * key changes, and the old one is retired, so a former Game Master's page
   * carries on as a player.
   */
  reset(): void;
}

/** The Game Master's single live connection, and which Game Master page holds it. */
interface GameMasterSlot {
  seen(pageId: string): void;
  canConnect(pageId: string): boolean;
  connect(pageId: string): void;
  disconnect(pageId: string): void;
  clear(): void;
}

/**
 * Create the Game Master's connection slot: the same page may always replace its
 * own connection, another only once the holder has gone quiet.
 * @param now The clock.
 * @returns Game Master slot.
 */
function createGameMasterSlot(now: () => number): GameMasterSlot {
  let holder: { pageId: string; seenAt: number } | null = null;

  return {
    seen: (pageId) => {
      if (holder?.pageId === pageId) holder.seenAt = now();
    },
    canConnect: (pageId) => holder === null || holder.pageId === pageId || now() - holder.seenAt >= OFFLINE_AFTER_MS,
    connect: (pageId) => {
      holder = { pageId, seenAt: now() };
    },
    disconnect: (pageId) => {
      if (holder?.pageId === pageId) holder = null;
    },
    clear: () => {
      holder = null;
    },
  };
}

/**
 * Create the Game Master role for a server session.
 * @param options The clock (the real one by default), how to make a new Game Master key,
 *   whether the first player may become Game Master before any Game Master connects, and
 *   a callback for each handover.
 * @returns Game Master role.
 */
export function createGameMasterRole(options: {
  clock?: Pick<Clock, 'now'>;
  newKey: () => string;
  firstPlayerGameMaster?: boolean;
  onHandover?: (name: string) => void;
}): GameMasterRole {
  const clock = options.clock ?? realClock;
  const now = () => clock.now();
  let currentKey = options.newKey();
  const retired = new Set<string>();
  let lastSeen: number | null = null;
  const slot = createGameMasterSlot(now);
  let pending: { player: PlayerInfo; token: string; endsAt: number } | null = null;
  let granted: { token: string; key: string } | null = null;
  let handoverName: string | null = null;
  let gameMasterPlayer: string | null = null;


  /**
   * Whether players may ask to take over, whatever the game is doing.
   * @returns True if a request would be accepted.
   */
  function mayAsk(): boolean {
    if (pending) return false;
    if (lastSeen === null) return options.firstPlayerGameMaster === true;
    return now() - lastSeen >= TAKEOVER_AFTER_MS;
  }

  /**
   * Hand the role to a player: retire the Game Master key and make a new one that
   * only their token can claim.
   * @param player The player taking over.
   * @param token Their claim token.
   */
  function grant(player: PlayerInfo, token: string): void {
    retired.add(currentKey);
    currentKey = options.newKey();
    granted = { token, key: currentKey };
    pending = null;
    lastSeen = now();
    handoverName = player.name;
    gameMasterPlayer = null;
    options.onHandover?.(player.name);
  }

  function request(player: PlayerInfo): TakeoverRequestOutcome {
    if (pending) return { ok: false, error: 'already_requested' };
    if (!mayAsk()) return { ok: false, error: 'game_master_online' };
    const token = crypto.randomBytes(16).toString('hex');
    if (lastSeen === null) {
      grant(player, token);
    } else {
      pending = { player, token, endsAt: now() + ANSWER_WITHIN_MS };
    }
    return { ok: true, token };
  }

  function answer(accept: boolean): boolean {
    if (!pending) return false;
    if (accept) {
      grant(pending.player, pending.token);
    } else {
      pending = null;
      lastSeen = now();
    }
    return true;
  }

  function tick(): boolean {
    if (!pending || now() < pending.endsAt) return false;
    grant(pending.player, pending.token);
    return true;
  }

  function claim(token: string): { ok: true; key: string } | { ok: false } {
    if (!granted || granted.token !== token) return { ok: false };
    const { key } = granted;
    granted = null;
    return { ok: true, key };
  }

  function reset(): void {
    retired.add(currentKey);
    currentKey = options.newKey();
    lastSeen = null;
    slot.clear();
    pending = null;
    granted = null;
    handoverName = null;
    gameMasterPlayer = null;
  }

  function state(gameNeedsGameMaster: boolean): GameMasterTakeoverState {
    return {
      available: gameNeedsGameMaster && mayAsk(),
      noGameMasterYet: lastSeen === null,
      request: pending && { playerId: pending.player.id, name: pending.player.name, endsAt: pending.endsAt },
    };
  }

  return {
    key: () => currentKey,
    isRetired: (key) => retired.has(key),
    heartbeat: (pageId, playerId) => {
      lastSeen = now();
      const before = gameMasterPlayer;
      if (slot.canConnect(pageId)) gameMasterPlayer = playerId ?? null;
      slot.seen(pageId);
      return gameMasterPlayer !== before;
    },
    playerId: () => gameMasterPlayer,
    canConnect: slot.canConnect,
    connect: (pageId) => {
      lastSeen = now();
      slot.connect(pageId);
    },
    disconnect: slot.disconnect,
    request,
    answer,
    tick,
    claim,
    state,
    lastHandover: () => handoverName,
    reset,
  };
}
