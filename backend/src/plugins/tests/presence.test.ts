import { describe, it, expect } from 'vitest';
import { createPresence, INACTIVE_AFTER_MS, OFFLINE_AFTER_MS } from '../presence.js';
import type { BaseGame } from '../types.js';
import { createPlayerStore } from '../../shared/stores/player-store.js';
import { createSessionStore } from '../../shared/stores/session-store.js';
import { withFakeTimers } from '../../shared/tests/helpers.js';
import { plugin as mindMatchPlugin } from '../../mindMatch/plugin.js';

/**
 * Start a Mind Match round with Alice, Bob and Carol, which waits on whoever
 * hasn't submitted, and a presence tracker on a clock the test controls.
 * @returns The game, the tracker, the clock and the player ids.
 */
function setup() {
  const playerStore = createPlayerStore();
  const game: BaseGame = mindMatchPlugin.definition.factory({
    clientGraceMs: 0,
    onStateChange: () => {},
    playerStore,
    sessionStore: createSessionStore(),
  });
  const ids = ['Alice', 'Bob', 'Carol'].map((name) => game.joinPlayer({ name }).playerId!);
  game.startRound(30000);
  const clock = { now: 0 };
  const presence = createPresence({ clock: { now: () => clock.now } });
  return { game, presence, clock, ids };
}

describe('presence', () => {
  describe('inactive players', () => {
    it('marks a player inactive once the game has waited on them long enough', async () => {
      await withFakeTimers(() => {
        const { game, presence, clock, ids } = setup();
        presence.track(game, ids);

        clock.now = INACTIVE_AFTER_MS - 1;
        presence.track(game, ids);
        expect(presence.inactive()).toEqual([]);

        clock.now = INACTIVE_AFTER_MS;
        presence.track(game, ids);
        expect(presence.inactive().sort()).toEqual([...ids].sort());
        expect(presence.isInactive(ids[0])).toBe(true);
      });
    });

    it('stops marking a player inactive once they act', async () => {
      await withFakeTimers(() => {
        const { game, presence, clock, ids } = setup();
        presence.track(game, ids);
        clock.now = INACTIVE_AFTER_MS;
        presence.track(game, ids);

        game.submitWord(ids[0], 'apple');
        presence.track(game, ids);

        expect(presence.isInactive(ids[0])).toBe(false);
        expect(presence.isInactive(ids[1])).toBe(true);
      });
    });

    it('reports whether anyone became or stopped being inactive', async () => {
      await withFakeTimers(() => {
        const { game, presence, clock, ids } = setup();
        expect(presence.track(game, ids)).toBe(false);
        clock.now = INACTIVE_AFTER_MS;
        expect(presence.track(game, ids)).toBe(true);
        expect(presence.track(game, ids)).toBe(false);
        game.submitWord(ids[0], 'apple');
        expect(presence.track(game, ids)).toBe(true);
      });
    });

    it('marks nobody inactive in a game that waits on nobody', async () => {
      await withFakeTimers(() => {
        const { game, presence, clock, ids } = setup();
        game.endGame?.();
        presence.track(game, ids);
        clock.now = INACTIVE_AFTER_MS * 10;
        presence.track(game, ids);

        expect(presence.inactive()).toEqual([]);
      });
    });
  });

  describe('offline players', () => {
    it('marks a player offline once their device has been silent long enough', async () => {
      await withFakeTimers(() => {
        const { game, presence, clock, ids } = setup();
        presence.track(game, ids);
        presence.heartbeat(ids[0]);

        clock.now = OFFLINE_AFTER_MS - 1;
        presence.heartbeat(ids[0]);
        presence.track(game, ids);
        expect(presence.offline()).toEqual([]);

        clock.now = OFFLINE_AFTER_MS;
        presence.track(game, ids);
        expect(presence.offline().sort()).toEqual([ids[1], ids[2]].sort());
        expect(presence.isOffline(ids[1])).toBe(true);
        expect(presence.isOffline(ids[0])).toBe(false);
      });
    });

    it('counts someone as online when first seen, so a new player is never offline straight away', async () => {
      await withFakeTimers(() => {
        const { game, presence, clock, ids } = setup();
        clock.now = OFFLINE_AFTER_MS * 5;
        presence.track(game, ids);

        expect(presence.offline()).toEqual([]);
      });
    });

    it('brings a player back online with their next heartbeat', async () => {
      await withFakeTimers(() => {
        const { game, presence, clock, ids } = setup();
        presence.track(game, ids);
        clock.now = OFFLINE_AFTER_MS;
        presence.track(game, ids);
        expect(presence.isOffline(ids[0])).toBe(true);

        presence.heartbeat(ids[0]);
        expect(presence.track(game, ids)).toBe(true);
        expect(presence.isOffline(ids[0])).toBe(false);
      });
    });

    it('forgets players who are no longer in the session', async () => {
      await withFakeTimers(() => {
        const { game, presence, clock, ids } = setup();
        presence.track(game, ids);
        clock.now = OFFLINE_AFTER_MS;
        presence.track(game, ids.slice(1));

        expect(presence.offline().sort()).toEqual([ids[1], ids[2]].sort());
      });
    });
  });

  describe('clearing', () => {
    it('forgets who was inactive or offline', async () => {
      await withFakeTimers(() => {
        const { game, presence, clock, ids } = setup();
        presence.track(game, ids);
        clock.now = Math.max(INACTIVE_AFTER_MS, OFFLINE_AFTER_MS);
        presence.track(game, ids);

        presence.clear();

        expect(presence.inactive()).toEqual([]);
        expect(presence.offline()).toEqual([]);
        expect(presence.track(game, [])).toBe(false);
      });
    });
  });
});
