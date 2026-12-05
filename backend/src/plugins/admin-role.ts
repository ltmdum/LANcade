import crypto from 'crypto';
import type { AdminTakeoverState, PlayerInfo } from '@lancade/shared';
import { OFFLINE_AFTER_MS } from './presence.js';

/** How long the admin must have been away before players may ask to take over. */
export const TAKEOVER_AFTER_MS = 30_000;

/** How long the admin has to answer a request before it is granted anyway. */
export const ANSWER_WITHIN_MS = 15_000;

/** The outcome of asking to take over. */
export type TakeoverRequestOutcome =
  | { ok: true; token: string }
  | { ok: false; error: 'admin_online' | 'already_requested' };

/**
 * Who holds the admin role, and how a player takes it over when the admin
 * may be offline. Players may ask once the admin has been away for
 * TAKEOVER_AFTER_MS; the first to ask is put to the admin, and becomes admin
 * if the admin accepts or doesn't answer within ANSWER_WITHIN_MS. The admin
 * key then changes, so the old admin link stops working and nobody can push
 * the new admin out.
 */
export interface AdminRole {
  /**
   * The current admin key.
   * @returns Admin key.
   */
  key(): string;

  /**
   * Whether a key was the admin key before a take-over.
   * @param key Key to check.
   * @returns True for a retired admin key.
   */
  isRetired(key: string): boolean;

  /**
   * Record a heartbeat from an admin page.
   * @param pageId The page's id, which it chose when it loaded.
   */
  heartbeat(pageId: string): void;

  /**
   * Whether an admin page may open the admin's live connection. There is
   * only ever one: the same page may always replace its own (stale)
   * connection, but another page only once the holder has been silent for
   * OFFLINE_AFTER_MS, so nobody can push out an admin who is still there.
   * @param pageId The page's id.
   * @returns True if it may connect.
   */
  canConnect(pageId: string): boolean;

  /**
   * Record that an admin page now holds the admin's live connection.
   * @param pageId The page's id.
   */
  connect(pageId: string): void;

  /**
   * Record that an admin page's live connection has closed.
   * @param pageId The page's id.
   */
  disconnect(pageId: string): void;

  /**
   * Ask to take over as admin. With nobody to ask (first-player admin on and
   * no admin yet), the role is granted straight away.
   * @param player The current player asking.
   * @returns A one-time token to claim the admin key with once granted, or why not.
   */
  request(player: PlayerInfo): TakeoverRequestOutcome;

  /**
   * The admin's answer to the pending request.
   * @param accept Whether the admin agrees to hand over.
   * @returns False if nobody has asked.
   */
  answer(accept: boolean): boolean;

  /**
   * Grant a request the admin hasn't answered in time. Call about once a second.
   * @returns True if the role was just handed over.
   */
  tick(): boolean;

  /**
   * Swap a granted request's token for the new admin key. Works once.
   * @param token The token returned by the request.
   * @returns The new admin key, or not ok.
   */
  claim(token: string): { ok: true; key: string } | { ok: false };

  /**
   * The take-over state everyone sees.
   * @param gameNeedsAdmin Whether the game is at a point only the admin can move on from.
   * @returns Take-over state.
   */
  state(gameNeedsAdmin: boolean): AdminTakeoverState;

  /**
   * Who took over most recently.
   * @returns Their name, or null if nobody has.
   */
  lastHandover(): string | null;
}

/** The admin's single live connection, and which admin page holds it. */
interface AdminSlot {
  seen(pageId: string): void;
  canConnect(pageId: string): boolean;
  connect(pageId: string): void;
  disconnect(pageId: string): void;
}

/**
 * Create the admin's connection slot: the same page may always replace its
 * own connection, another only once the holder has gone quiet.
 * @param now The clock.
 * @returns Admin slot.
 */
function createAdminSlot(now: () => number): AdminSlot {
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
  };
}

/**
 * Create the admin role for a server session.
 * @param options A clock (which tests replace), how to make a new admin key,
 *   whether the first player may become admin before any admin connects, and
 *   a callback for each handover.
 * @returns Admin role.
 */
export function createAdminRole(options: {
  now?: () => number;
  newKey: () => string;
  firstPlayerAdmin?: boolean;
  onHandover?: (name: string) => void;
}): AdminRole {
  const now = options.now ?? Date.now;
  let currentKey = options.newKey();
  const retired = new Set<string>();
  let lastSeen: number | null = null;
  const slot = createAdminSlot(now);
  let pending: { player: PlayerInfo; token: string; endsAt: number } | null = null;
  let granted: { token: string; key: string } | null = null;
  let handoverName: string | null = null;


  /**
   * Whether players may ask to take over, whatever the game is doing.
   * @returns True if a request would be accepted.
   */
  function mayAsk(): boolean {
    if (pending) return false;
    if (lastSeen === null) return options.firstPlayerAdmin === true;
    return now() - lastSeen >= TAKEOVER_AFTER_MS;
  }

  /**
   * Hand the role to a player: retire the admin key and make a new one that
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
    options.onHandover?.(player.name);
  }

  function request(player: PlayerInfo): TakeoverRequestOutcome {
    if (pending) return { ok: false, error: 'already_requested' };
    if (!mayAsk()) return { ok: false, error: 'admin_online' };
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

  function state(gameNeedsAdmin: boolean): AdminTakeoverState {
    return {
      available: gameNeedsAdmin && mayAsk(),
      noAdminYet: lastSeen === null,
      request: pending && { playerId: pending.player.id, name: pending.player.name, endsAt: pending.endsAt },
    };
  }

  return {
    key: () => currentKey,
    isRetired: (key) => retired.has(key),
    heartbeat: (pageId) => {
      lastSeen = now();
      slot.seen(pageId);
    },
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
  };
}
