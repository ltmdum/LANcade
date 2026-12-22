import { describe, it, expect, vi } from 'vitest';
import { ANSWER_WITHIN_MS } from '@lancade/shared';
import { createGameMasterRole, TAKEOVER_AFTER_MS } from '../game-master-role.js';
import { OFFLINE_AFTER_MS } from '../presence.js';

const ALICE = { id: 'alice-id', name: 'Alice' };
const BOB = { id: 'bob-id', name: 'Bob' };

/**
 * Create a Game Master role on a clock the test controls, with predictable keys.
 * @param firstPlayerGameMaster Whether the first player may become Game Master before any Game Master connects.
 * @returns The role, the clock and the handover callback.
 */
function setup(firstPlayerGameMaster = false) {
  const clock = { now: 0 };
  let keys = 0;
  const onHandover = vi.fn();
  const role = createGameMasterRole({
    clock: { now: () => clock.now },
    newKey: () => `KEY${(keys += 1)}`,
    firstPlayerGameMaster,
    onHandover,
  });
  return { role, clock, onHandover };
}

/**
 * Set up with a Game Master who was last seen at time 0 and has since been away
 * long enough for players to ask to take over.
 * @returns The role, the clock and the handover callback.
 */
function gameMasterAway() {
  const setupResult = setup();
  setupResult.role.heartbeat('page-1');
  setupResult.clock.now = TAKEOVER_AFTER_MS;
  return setupResult;
}

/**
 * Unwrap a successful request.
 * @param outcome Request outcome.
 * @returns The claim token.
 */
function tokenOf(outcome: ReturnType<ReturnType<typeof createGameMasterRole>['request']>): string {
  if (!outcome.ok) throw new Error(outcome.error);
  return outcome.token;
}

describe('Game Master role', () => {
  it('starts with a Game Master key', () => {
    const { role } = setup();
    expect(role.key()).toBe('KEY1');
    expect(role.isRetired('KEY1')).toBe(false);
  });

  describe('offering a take-over', () => {
    it('offers it only once the Game Master has been away for a while', () => {
      const { role, clock } = setup();
      role.heartbeat('page-1');

      clock.now = TAKEOVER_AFTER_MS - 1;
      expect(role.state(true).available).toBe(false);
      clock.now = TAKEOVER_AFTER_MS;
      expect(role.state(true).available).toBe(true);
    });

    it("counts 20 seconds from the Game Master page's last heartbeat", () => {
      const { role, clock } = setup();
      role.heartbeat('page-1');
      clock.now = 10_000;
      role.heartbeat('page-1');

      clock.now = 29_999;
      expect(role.state(true).available).toBe(false);
      clock.now = 30_000;
      expect(role.state(true).available).toBe(true);
    });

    it('offers it only while the game needs a Game Master', () => {
      const { role } = gameMasterAway();
      expect(role.state(false).available).toBe(false);
    });

    it('never offers it before any Game Master has connected, by default', () => {
      const { role, clock } = setup();
      clock.now = TAKEOVER_AFTER_MS * 10;

      expect(role.state(true)).toMatchObject({ available: false, noGameMasterYet: true });
      expect(role.request(ALICE)).toEqual({ ok: false, error: 'game_master_online' });
    });

    it('with first-player Game Master on, lets the first player become Game Master straight away', () => {
      const { role, onHandover } = setup(true);
      expect(role.state(true)).toMatchObject({ available: true, noGameMasterYet: true });

      const token = tokenOf(role.request(ALICE));

      expect(role.claim(token)).toEqual({ ok: true, key: 'KEY2' });
      expect(onHandover).toHaveBeenCalledWith('Alice');
    });
  });

  describe('asking to take over', () => {
    it('gives the Game Master 5 seconds to answer', () => {
      const { role, clock } = gameMasterAway();
      role.request(ALICE);

      expect(role.state(true).request?.endsAt).toBe(clock.now + 5_000);
      clock.now += 4_999;
      expect(role.tick()).toBe(false);
      clock.now += 1;
      expect(role.tick()).toBe(true);
    });


    it('refuses a request while the Game Master is around', () => {
      const { role } = setup();
      role.connect('page-1');
      expect(role.request(ALICE)).toEqual({ ok: false, error: 'game_master_online' });
    });

    it('takes only the first request, and tells everyone who asked', () => {
      const { role } = gameMasterAway();
      tokenOf(role.request(ALICE));

      expect(role.request(BOB)).toEqual({ ok: false, error: 'already_requested' });
      expect(role.state(true)).toEqual({
        available: false,
        noGameMasterYet: false,
        request: { playerId: 'alice-id', name: 'Alice', endsAt: TAKEOVER_AFTER_MS + ANSWER_WITHIN_MS },
      });
    });

    it('hands over when the Game Master accepts, retiring the old key', () => {
      const { role, onHandover } = gameMasterAway();
      const token = tokenOf(role.request(ALICE));

      expect(role.answer(true)).toBe(true);

      expect(role.claim(token)).toEqual({ ok: true, key: 'KEY2' });
      expect(role.key()).toBe('KEY2');
      expect(role.isRetired('KEY1')).toBe(true);
      expect(role.lastHandover()).toBe('Alice');
      expect(onHandover).toHaveBeenCalledWith('Alice');
      expect(role.state(true).request).toBeNull();
    });

    it('hands over when the Game Master does not answer in time', () => {
      const { role, clock } = gameMasterAway();
      const token = tokenOf(role.request(ALICE));

      clock.now += ANSWER_WITHIN_MS - 1;
      expect(role.tick()).toBe(false);
      expect(role.claim(token)).toEqual({ ok: false });

      clock.now += 1;
      expect(role.tick()).toBe(true);
      expect(role.claim(token)).toEqual({ ok: true, key: 'KEY2' });
    });

    it('keeps the Game Master when they decline, and stops offering a take-over', () => {
      const { role, onHandover } = gameMasterAway();
      const token = tokenOf(role.request(ALICE));

      expect(role.answer(false)).toBe(true);

      expect(role.claim(token)).toEqual({ ok: false });
      expect(role.key()).toBe('KEY1');
      expect(role.state(true)).toMatchObject({ available: false, request: null });
      expect(onHandover).not.toHaveBeenCalled();
    });

    it('ignores an answer when nobody has asked', () => {
      const { role } = setup();
      expect(role.answer(true)).toBe(false);
    });

    it('lets only the requester claim the key, and only once', () => {
      const { role } = gameMasterAway();
      const token = tokenOf(role.request(ALICE));
      role.answer(true);

      expect(role.claim('someone-else')).toEqual({ ok: false });
      expect(role.claim(token)).toEqual({ ok: true, key: 'KEY2' });
      expect(role.claim(token)).toEqual({ ok: false });
    });

    it('waits for the new Game Master before offering a take-over again', () => {
      const { role, clock } = gameMasterAway();
      tokenOf(role.request(ALICE));
      role.answer(true);

      clock.now += TAKEOVER_AFTER_MS - 1;
      expect(role.state(true).available).toBe(false);
      clock.now += 1;
      expect(role.state(true).available).toBe(true);
    });
  });

  describe('the Game Master connection', () => {
    it('lets the first Game Master page connect', () => {
      const { role } = setup();
      expect(role.canConnect('page-1')).toBe(true);
    });

    it('keeps a second device out while the Game Master page is still there', () => {
      const { role, clock } = setup();
      role.connect('page-1');
      clock.now = OFFLINE_AFTER_MS - 1;

      expect(role.canConnect('page-2')).toBe(false);
    });

    it('lets the same page reconnect straight away, replacing its stale connection', () => {
      const { role, clock } = setup();
      role.connect('page-1');
      clock.now = 1000;
      role.heartbeat('page-1');

      expect(role.canConnect('page-1')).toBe(true);
    });

    it('lets a second device in once the Game Master page has been silent for a while', () => {
      const { role, clock } = setup();
      role.connect('page-1');
      clock.now = 5000;
      role.heartbeat('page-1');

      clock.now = 5000 + OFFLINE_AFTER_MS - 1;
      expect(role.canConnect('page-2')).toBe(false);
      clock.now = 5000 + OFFLINE_AFTER_MS;
      expect(role.canConnect('page-2')).toBe(true);
    });

    it('frees the slot when the Game Master page disconnects', () => {
      const { role } = setup();
      role.connect('page-1');
      role.disconnect('page-1');

      expect(role.canConnect('page-2')).toBe(true);
    });

    it('ignores a disconnect from a page that no longer holds the slot', () => {
      const { role, clock } = setup();
      role.connect('page-1');
      clock.now = OFFLINE_AFTER_MS;
      role.connect('page-2');
      role.disconnect('page-1');

      expect(role.canConnect('page-3')).toBe(false);
    });

    it('counts a connection as the Game Master being there', () => {
      const { role, clock } = setup();
      role.connect('page-1');
      clock.now = TAKEOVER_AFTER_MS - 1;

      expect(role.state(true).available).toBe(false);
    });
  });

  describe('which player is the Game Master', () => {
    it('knows nobody before the Game Master page says who it plays as', () => {
      const { role } = setup();
      role.connect('page-1');

      expect(role.playerId()).toBeNull();
    });

    it("takes the player from the Game Master page's heartbeat, saying when that changes", () => {
      const { role } = setup();
      role.connect('page-1');

      expect(role.heartbeat('page-1', 'alice-id')).toBe(true);
      expect(role.heartbeat('page-1', 'alice-id')).toBe(false);
      expect(role.playerId()).toBe('alice-id');
    });

    it('forgets the player once the Game Master only watches', () => {
      const { role } = setup();
      role.connect('page-1');
      role.heartbeat('page-1', 'alice-id');
      role.heartbeat('page-1');

      expect(role.playerId()).toBeNull();
    });

    it('ignores a second Game Master page kept out of the connection', () => {
      const { role } = setup();
      role.connect('page-1');
      role.heartbeat('page-1', 'alice-id');

      expect(role.heartbeat('page-2', 'bob-id')).toBe(false);
      expect(role.playerId()).toBe('alice-id');
    });

    it('forgets the old Game Master on a take-over', () => {
      const { role, clock } = setup();
      role.heartbeat('page-1', 'alice-id');
      clock.now = TAKEOVER_AFTER_MS;
      role.request(BOB);
      role.answer(true);

      expect(role.playerId()).toBeNull();
    });

    it('forgets the Game Master on a reset', () => {
      const { role } = setup();
      role.heartbeat('page-1', 'alice-id');

      role.reset();

      expect(role.playerId()).toBeNull();
    });
  });

  describe('resetting', () => {
    it('lets the next player become Game Master straight away, as on a fresh start', () => {
      const { role } = setup(true);
      const token = tokenOf(role.request(ALICE));
      role.claim(token);
      role.connect('alice-page');

      role.reset();

      expect(role.state(true).noGameMasterYet).toBe(true);
      expect(role.canConnect('bob-page')).toBe(true);
      const bobToken = tokenOf(role.request(BOB));
      expect(role.claim(bobToken)).toEqual({ ok: true, key: role.key() });
    });

    it('retires the old Game Master key without naming a new Game Master', () => {
      const { role } = setup(true);
      const before = role.key();
      role.claim(tokenOf(role.request(ALICE)));
      const alicesKey = role.key();

      role.reset();

      expect(role.isRetired(before)).toBe(true);
      expect(role.isRetired(alicesKey)).toBe(true);
      expect(role.key()).not.toBe(alicesKey);
      expect(role.lastHandover()).toBeNull();
    });

    it('drops a request still waiting for the Game Master', () => {
      const { role } = gameMasterAway();
      role.request(ALICE);

      role.reset();

      expect(role.state(true).request).toBeNull();
      expect(role.answer(true)).toBe(false);
    });
  });
});
