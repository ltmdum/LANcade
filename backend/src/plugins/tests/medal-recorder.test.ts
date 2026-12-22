import { describe, it, expect } from 'vitest';
import type { MedalTally } from '@lancade/shared';
import { createMedalRecorder, MEDAL_TALLY_KEY, mergeMedalTallies } from '../medal-recorder.js';
import type { BaseGame } from '../types.js';
import { createPlayerStore } from '../../shared/stores/player-store.js';
import { createSessionStore } from '../../shared/stores/session-store.js';
import { withFakeTimers } from '../../shared/tests/helpers.js';
import { plugin as mindMatchPlugin } from '../../mindMatch/plugin.js';
import { plugin as telepathyPlugin } from '../../telepathy/plugin.js';

/**
 * Create a Mind Match game with Alice, Bob and Charlie, and a medal recorder.
 * @returns The game, the stores, the recorder and the player ids.
 */
function setup() {
  const playerStore = createPlayerStore();
  const sessionStore = createSessionStore();
  const game: BaseGame = mindMatchPlugin.definition.factory({
    clientGraceMs: 0,
    onStateChange: () => {},
    playerStore,
    sessionStore,
  });
  const [alice, bob, charlie] = ['Alice', 'Bob', 'Charlie'].map((name) => playerStore.joinPlayer({ name }).playerId!);
  const recorder = createMedalRecorder(sessionStore);
  const tally = () => sessionStore.get<MedalTally>(MEDAL_TALLY_KEY);
  return { game, playerStore, recorder, tally, alice, bob, charlie };
}

/**
 * Play Mind Match until Alice and Bob win together and Charlie comes second.
 * @param game The game.
 * @param ids Alice, Bob and Charlie's ids.
 */
function playToWin(game: BaseGame, [alice, bob, charlie]: string[]): void {
  game.updateSettings?.({ winningScore: 10 });
  while (game.getLifecycleStage() !== 'complete') {
    game.startRound(1000);
    game.submitWord(alice, 'match');
    game.submitWord(bob, 'match');
    game.submitWord(charlie, 'other');
  }
}

describe('medal recorder', () => {
  it('awards nothing before the game is complete', async () => {
    await withFakeTimers(() => {
      const { game, recorder, tally } = setup();
      recorder.record(game);
      expect(tally()).toBeUndefined();
    });
  });

  it('awards the medals once the game is complete', async () => {
    await withFakeTimers(() => {
      const { game, recorder, tally, alice, bob, charlie } = setup();
      playToWin(game, [alice, bob, charlie]);
      recorder.record(game);
      recorder.record(game);
      expect(tally()?.Alice).toEqual({ gold: 1, silver: 0, bronze: 0, total: 1 });
      expect(tally()?.Charlie).toEqual({ gold: 0, silver: 0, bronze: 1, total: 1 });
    });
  });

  it('does not award the medals again when a player is ejected on the results screen', async () => {
    await withFakeTimers(() => {
      const { game, playerStore, recorder, tally, alice, bob, charlie } = setup();
      playToWin(game, [alice, bob, charlie]);
      recorder.record(game);
      const awarded = structuredClone(tally());

      playerStore.removePlayer(charlie);
      recorder.record(game);

      expect(tally()).toEqual(awarded);
    });
  });

  it('does not award the medals again when a player is renamed on the results screen', async () => {
    await withFakeTimers(() => {
      const { game, playerStore, recorder, tally, alice, bob, charlie } = setup();
      playToWin(game, [alice, bob, charlie]);
      recorder.record(game);
      const awarded = structuredClone(tally());

      playerStore.joinPlayer({ playerId: alice, name: 'Alicia' });
      recorder.record(game);

      expect(tally()).toEqual(awarded);
    });
  });

  it('awards the medals for the next game, even when it ends the same way', async () => {
    await withFakeTimers(() => {
      const { game, recorder, tally, alice, bob, charlie } = setup();
      playToWin(game, [alice, bob, charlie]);
      recorder.record(game);

      game.endGame?.();
      recorder.record(game);
      playToWin(game, [alice, bob, charlie]);
      recorder.record(game);

      expect(tally()?.Alice).toEqual({ gold: 2, silver: 0, bronze: 0, total: 2 });
    });
  });

  it('awards nothing for a game without medals', async () => {
    await withFakeTimers(() => {
      const playerStore = createPlayerStore();
      const sessionStore = createSessionStore();
      const game = telepathyPlugin.definition.factory({
        clientGraceMs: 0,
        onStateChange: () => {},
        playerStore,
        sessionStore,
      });
      createMedalRecorder(sessionStore).record(game);
      expect(sessionStore.get(MEDAL_TALLY_KEY)).toBeUndefined();
    });
  });

  describe('renaming', () => {
    const medals = (gold: number, silver: number, bronze: number) => ({ gold, silver, bronze, total: gold + silver + bronze });

    it('moves a player\'s medals to their new name', () => {
      const sessionStore = createSessionStore();
      sessionStore.set(MEDAL_TALLY_KEY, { Sam: medals(2, 0, 1), Jo: medals(0, 1, 0) });

      createMedalRecorder(sessionStore).rename('Sam', 'Samuel');

      expect(sessionStore.get<MedalTally>(MEDAL_TALLY_KEY)).toEqual({ Samuel: medals(2, 0, 1), Jo: medals(0, 1, 0) });
    });

    it('knows which names have medals, whatever their case', () => {
      const sessionStore = createSessionStore();
      const recorder = createMedalRecorder(sessionStore);
      expect(recorder.hasMedals('Priya')).toBe(false);

      sessionStore.set(MEDAL_TALLY_KEY, { Priya: medals(0, 0, 1) });

      expect(recorder.hasMedals('priya')).toBe(true);
      expect(recorder.hasMedals('Jo')).toBe(false);
    });

    it('leaves the tally alone for a player with no medals', () => {
      const sessionStore = createSessionStore();
      sessionStore.set(MEDAL_TALLY_KEY, { Jo: medals(0, 1, 0) });

      createMedalRecorder(sessionStore).rename('Sam', 'Samuel');

      expect(sessionStore.get<MedalTally>(MEDAL_TALLY_KEY)).toEqual({ Jo: medals(0, 1, 0) });
    });
  });
});

describe('mergeMedalTallies', () => {
  it('merges empty tallies into an empty one', () => {
    expect(mergeMedalTallies({}, {})).toEqual({});
  });
});
