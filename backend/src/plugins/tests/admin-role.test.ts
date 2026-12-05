import { describe, it, expect, vi } from 'vitest';
import { createAdminRole, TAKEOVER_AFTER_MS, ANSWER_WITHIN_MS } from '../admin-role.js';
import { OFFLINE_AFTER_MS } from '../presence.js';

const ALICE = { id: 'alice-id', name: 'Alice' };
const BOB = { id: 'bob-id', name: 'Bob' };

/**
 * Create an admin role on a clock the test controls, with predictable keys.
 * @param firstPlayerAdmin Whether the first player may become admin before any admin connects.
 * @returns The role, the clock and the handover callback.
 */
function setup(firstPlayerAdmin = false) {
  const clock = { now: 0 };
  let keys = 0;
  const onHandover = vi.fn();
  const role = createAdminRole({
    now: () => clock.now,
    newKey: () => `KEY${(keys += 1)}`,
    firstPlayerAdmin,
    onHandover,
  });
  return { role, clock, onHandover };
}

/**
 * Set up with an admin who was last seen at time 0 and has since been away
 * long enough for players to ask to take over.
 * @returns The role, the clock and the handover callback.
 */
function adminAway() {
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
function tokenOf(outcome: ReturnType<ReturnType<typeof createAdminRole>['request']>): string {
  if (!outcome.ok) throw new Error(outcome.error);
  return outcome.token;
}

describe('admin role', () => {
  it('starts with an admin key', () => {
    const { role } = setup();
    expect(role.key()).toBe('KEY1');
    expect(role.isRetired('KEY1')).toBe(false);
  });

  describe('offering a take-over', () => {
    it('offers it only once the admin has been away for a while', () => {
      const { role, clock } = setup();
      role.heartbeat('page-1');

      clock.now = TAKEOVER_AFTER_MS - 1;
      expect(role.state(true).available).toBe(false);
      clock.now = TAKEOVER_AFTER_MS;
      expect(role.state(true).available).toBe(true);
    });

    it('offers it only while the game needs an admin', () => {
      const { role } = adminAway();
      expect(role.state(false).available).toBe(false);
    });

    it('never offers it before any admin has connected, by default', () => {
      const { role, clock } = setup();
      clock.now = TAKEOVER_AFTER_MS * 10;

      expect(role.state(true)).toMatchObject({ available: false, noAdminYet: true });
      expect(role.request(ALICE)).toEqual({ ok: false, error: 'admin_online' });
    });

    it('with first-player admin on, lets the first player become admin straight away', () => {
      const { role, onHandover } = setup(true);
      expect(role.state(true)).toMatchObject({ available: true, noAdminYet: true });

      const token = tokenOf(role.request(ALICE));

      expect(role.claim(token)).toEqual({ ok: true, key: 'KEY2' });
      expect(onHandover).toHaveBeenCalledWith('Alice');
    });
  });

  describe('asking to take over', () => {
    it('refuses a request while the admin is around', () => {
      const { role } = setup();
      role.connect('page-1');
      expect(role.request(ALICE)).toEqual({ ok: false, error: 'admin_online' });
    });

    it('takes only the first request, and tells everyone who asked', () => {
      const { role } = adminAway();
      tokenOf(role.request(ALICE));

      expect(role.request(BOB)).toEqual({ ok: false, error: 'already_requested' });
      expect(role.state(true)).toEqual({
        available: false,
        noAdminYet: false,
        request: { playerId: 'alice-id', name: 'Alice', endsAt: TAKEOVER_AFTER_MS + ANSWER_WITHIN_MS },
      });
    });

    it('hands over when the admin accepts, retiring the old key', () => {
      const { role, onHandover } = adminAway();
      const token = tokenOf(role.request(ALICE));

      expect(role.answer(true)).toBe(true);

      expect(role.claim(token)).toEqual({ ok: true, key: 'KEY2' });
      expect(role.key()).toBe('KEY2');
      expect(role.isRetired('KEY1')).toBe(true);
      expect(role.lastHandover()).toBe('Alice');
      expect(onHandover).toHaveBeenCalledWith('Alice');
      expect(role.state(true).request).toBeNull();
    });

    it('hands over when the admin does not answer in time', () => {
      const { role, clock } = adminAway();
      const token = tokenOf(role.request(ALICE));

      clock.now += ANSWER_WITHIN_MS - 1;
      expect(role.tick()).toBe(false);
      expect(role.claim(token)).toEqual({ ok: false });

      clock.now += 1;
      expect(role.tick()).toBe(true);
      expect(role.claim(token)).toEqual({ ok: true, key: 'KEY2' });
    });

    it('keeps the admin when they decline, and stops offering a take-over', () => {
      const { role, onHandover } = adminAway();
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
      const { role } = adminAway();
      const token = tokenOf(role.request(ALICE));
      role.answer(true);

      expect(role.claim('someone-else')).toEqual({ ok: false });
      expect(role.claim(token)).toEqual({ ok: true, key: 'KEY2' });
      expect(role.claim(token)).toEqual({ ok: false });
    });

    it('waits for the new admin before offering a take-over again', () => {
      const { role, clock } = adminAway();
      tokenOf(role.request(ALICE));
      role.answer(true);

      clock.now += TAKEOVER_AFTER_MS - 1;
      expect(role.state(true).available).toBe(false);
      clock.now += 1;
      expect(role.state(true).available).toBe(true);
    });
  });

  describe('the admin connection', () => {
    it('lets the first admin page connect', () => {
      const { role } = setup();
      expect(role.canConnect('page-1')).toBe(true);
    });

    it('keeps a second device out while the admin page is still there', () => {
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

    it('lets a second device in once the admin page has been silent for a while', () => {
      const { role, clock } = setup();
      role.connect('page-1');
      clock.now = 5000;
      role.heartbeat('page-1');

      clock.now = 5000 + OFFLINE_AFTER_MS - 1;
      expect(role.canConnect('page-2')).toBe(false);
      clock.now = 5000 + OFFLINE_AFTER_MS;
      expect(role.canConnect('page-2')).toBe(true);
    });

    it('frees the slot when the admin page disconnects', () => {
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

    it('counts a connection as the admin being there', () => {
      const { role, clock } = setup();
      role.connect('page-1');
      clock.now = TAKEOVER_AFTER_MS - 1;

      expect(role.state(true).available).toBe(false);
    });
  });
});
