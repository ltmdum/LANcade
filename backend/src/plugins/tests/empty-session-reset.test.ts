import { describe, it, expect, vi } from 'vitest';
import { categories } from '../../shared/stores/categories.js';
import { createEmptySessionReset, RESET_WHEN_EMPTY_AFTER_MS, type SessionParts } from '../empty-session-reset.js';
import { createGameMasterRole } from '../game-master-role.js';
import { createPresence, OFFLINE_AFTER_MS } from '../presence.js';
import { createPlayerColours } from '../player-colours.js';
import { createWaitingPlayers } from '../waiting-players.js';
import { createPlayerStore } from '../../shared/stores/player-store.js';
import { createSessionStore } from '../../shared/stores/session-store.js';

/**
 * A session's parts, as the server makes them, with the first-player Game
 * Master on.
 * @returns The session's parts.
 */
function sessionParts(): SessionParts & {
  playerStore: ReturnType<typeof createPlayerStore>;
  sessionStore: ReturnType<typeof createSessionStore>;
  gameMasterRole: ReturnType<typeof createGameMasterRole>;
  playerColours: ReturnType<typeof createPlayerColours>;
} {
  const playerStore = createPlayerStore();
  const presence = createPresence();
  let keys = 0;
  return {
    playerStore,
    presence,
    waitingPlayers: createWaitingPlayers({ playerStore, onChange: () => {}, presence }),
    sessionStore: createSessionStore(),
    gameMasterRole: createGameMasterRole({ newKey: () => `KEY${(keys += 1)}`, firstPlayerGameMaster: true }),
    playerColours: createPlayerColours(),
  };
}

/**
 * An empty-session reset on a clock the test controls.
 * @param afterMs How long the server must be empty.
 * @returns The reset, the clock, the session's parts and the reset callback.
 */
function setup(afterMs?: number) {
  const clock = { now: 0 };
  const onReset = vi.fn();
  const session = sessionParts();
  const reset = createEmptySessionReset({ clock: { now: () => clock.now }, afterMs, session, onReset });
  return { reset, clock, session, onReset };
}

/** When a device that last sent a heartbeat at 0 stops counting as connected. */
const GONE = OFFLINE_AFTER_MS;

describe('empty-session reset', () => {
  it('resets once no device has sent a heartbeat for long enough', () => {
    const { reset, clock, onReset } = setup();
    reset.heartbeat();
    reset.tick();
    clock.now = GONE;
    reset.tick();

    clock.now = GONE + RESET_WHEN_EMPTY_AFTER_MS - 1;
    expect(reset.tick()).toBe(false);
    clock.now = GONE + RESET_WHEN_EMPTY_AFTER_MS;
    expect(reset.tick()).toBe(true);
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('counts a device as connected until it has gone quiet', () => {
    const { reset, clock, onReset } = setup(5000);
    reset.heartbeat();
    clock.now = GONE - 1;
    reset.tick();
    clock.now = GONE - 1 + 5000;
    expect(reset.tick()).toBe(false);
    expect(onReset).not.toHaveBeenCalled();
  });

  it('starts the wait again when a device sends a heartbeat', () => {
    const { reset, clock, onReset } = setup();
    reset.heartbeat();
    clock.now = GONE;
    reset.tick();
    clock.now = GONE + RESET_WHEN_EMPTY_AFTER_MS - 1;
    reset.heartbeat();
    reset.tick();

    clock.now = GONE + RESET_WHEN_EMPTY_AFTER_MS;
    expect(reset.tick()).toBe(false);
    expect(onReset).not.toHaveBeenCalled();
  });

  it('leaves a session no device has visited alone', () => {
    const { reset, clock, onReset } = setup();
    reset.tick();
    clock.now = RESET_WHEN_EMPTY_AFTER_MS * 2;
    expect(reset.tick()).toBe(false);
    expect(onReset).not.toHaveBeenCalled();
  });

  it('resets only once until a device comes back', () => {
    const { reset, clock, onReset } = setup();
    reset.heartbeat();
    clock.now = GONE;
    reset.tick();
    clock.now = GONE + RESET_WHEN_EMPTY_AFTER_MS;
    reset.tick();
    clock.now = GONE + RESET_WHEN_EMPTY_AFTER_MS * 3;
    expect(reset.tick()).toBe(false);
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('waits as long as it is told to', () => {
    const { reset, clock } = setup(5000);
    reset.heartbeat();
    clock.now = GONE;
    reset.tick();
    clock.now = GONE + 5000;
    expect(reset.tick()).toBe(true);
  });

  it('forgets the players, medals, used words, custom categories, colours and Game Master', () => {
    const { reset, clock, session } = setup();
    const builtIn = categories.length;
    session.playerStore.joinPlayer({ name: 'Alice' });
    session.sessionStore.set('olympics:tally', { Alice: 1 });
    session.sessionStore.set('shared:used-words', new Set(['apple']));
    categories.push('Custom: Snacks');
    session.gameMasterRole.request({ id: 'alice-id', name: 'Alice' });
    session.playerColours.update(['alice-id', 'bob-id']);

    reset.heartbeat();
    clock.now = GONE;
    reset.tick();
    clock.now = GONE + RESET_WHEN_EMPTY_AFTER_MS;
    reset.tick();

    expect(session.playerStore.listPlayers()).toEqual([]);
    expect(session.sessionStore.get('shared:used-words')).toBeUndefined();
    expect(session.sessionStore.keys()).toEqual([]);
    expect(categories).toHaveLength(builtIn);
    expect(session.gameMasterRole.state(true).noGameMasterYet).toBe(true);
    expect(session.playerColours.update(['bob-id'])).toEqual({ 'bob-id': 0 });
  });
});
