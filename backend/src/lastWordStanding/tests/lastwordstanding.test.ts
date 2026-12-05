import { describe, it, expect } from 'vitest';
import { createGame } from '../lastwordstanding.js';
import { createPlayerStore } from '../../shared/stores/player-store.js';
import { withFakeTimers, withStubbedRandom, pickOtherLetter } from '../../shared/tests/helpers.js';

/**
 * Drive the game flow to eliminate a target player.
 * @param game Last Word Standing game instance.
 * @param targetId Player to eliminate.
 * @param voterIds Voters who will reject the word.
 */
function eliminatePlayer(
  game: ReturnType<typeof createGame>,
  targetId: string,
  voterIds: string[]
): void {
  let state = game.getState();
  // Submit a word by current player (who should be targetId)
  const word = `${state.match.currentLetter}test`;
  game.submitWord(targetId, word);

  // Reject the word
  for (const voterId of voterIds) {
    game.submitVotes(voterId, 'reject');
  }

  // Last chance - submit another word and reject again
  state = game.getState();
  const lastChanceWord = `${state.match.currentLetter}last`;
  game.submitWord(targetId, lastChanceWord);

  for (const voterId of voterIds) {
    game.submitVotes(voterId, 'reject');
  }
}

let wordSeq = 0;

/**
 * Accept the current player's word with unanimous accept votes.
 * @param game Last Word Standing game instance.
 */
function acceptCurrentTurn(game: ReturnType<typeof createGame>): void {
  const state = game.getState();
  const submitter = state.match.currentPlayerId!;
  const voters = state.match.order.filter((id) => id !== submitter);
  const word = `${state.match.currentLetter}ok${wordSeq}`;
  wordSeq += 1;
  game.submitWord(submitter, word);
  for (const voter of voters) {
    game.submitVotes(voter, 'accept');
  }
}

/**
 * Reject the current player's word twice to eliminate them.
 * @param game Last Word Standing game instance.
 */
function eliminateCurrentPlayer(game: ReturnType<typeof createGame>): void {
  const state = game.getState();
  const target = state.match.currentPlayerId!;
  const voters = state.match.order.filter((id) => id !== target);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const current = game.getState();
    const word = `${current.match.currentLetter}bad${wordSeq}`;
    wordSeq += 1;
    game.submitWord(target, word);
    for (const voter of voters) {
      game.submitVotes(voter, 'reject');
    }
  }
}

describe('lastwordstanding', () => {
  it('validates round start requirements', async () => {
    await withFakeTimers((_timers) => {
      const store = createPlayerStore();
      const game = createGame({ playerStore: store });
      const noPlayers = game.startRound(1000);
      expect(noPlayers.ok).toBe(false);
      expect(noPlayers.reason).toBe('no_players');

      store.joinPlayer({ name: 'Solo' });
      const invalidDuration = game.startRound(-10);
      expect(invalidDuration.ok).toBe(false);
      expect(invalidDuration.reason).toBe('invalid_duration');
    });
  });

  it('handles voting, last chance, and elimination', async () => {
    await withFakeTimers((_timers) =>
      withStubbedRandom(0, () => {
        const store = createPlayerStore();
        const alex = store.joinPlayer({ name: 'Alex' }).playerId!;
        const bri = store.joinPlayer({ name: 'Bri' }).playerId!;
        const cal = store.joinPlayer({ name: 'Cal' }).playerId!;

        const game = createGame({ playerStore: store });
        const start = game.startRound(5000);
        expect(start.ok).toBe(true);

        let state = game.getState();
        const currentId = state.match.currentPlayerId!;
        const otherIds = state.match.order.filter((id) => id !== currentId);

        const notTurn = game.submitWord(otherIds[0], 'Apple');
        expect(notTurn.ok).toBe(false);
        expect(notTurn.reason).toBe('not_turn');

        const badLetter = pickOtherLetter(state.match.currentLetter!);
        const invalid = game.submitWord(currentId, `${badLetter}est`);
        expect(invalid.ok).toBe(false);
        expect(invalid.reason).toBe('invalid_letter');

        const firstWord = `${state.match.currentLetter}pple`;
        const accepted = game.submitWord(currentId, firstWord);
        expect(accepted.ok).toBe(true);

        state = game.getState();
        expect(state.match.state).toBe('voting');

        const selfVote = game.submitVotes(currentId, 'accept');
        expect(selfVote.ok).toBe(false);
        expect(selfVote.reason).toBe('not_eligible');

        const rejectOne = game.submitVotes(otherIds[0], 'reject');
        const rejectTwo = game.submitVotes(otherIds[1], 'reject');
        expect(rejectOne.ok).toBe(true);
        expect(rejectTwo.ok).toBe(true);

        state = game.getState();
        expect(state.match.state).toBe('active');
        expect(state.match.lastChance).toBe(true);
        expect(state.match.currentPlayerId).toBe(currentId);

        const lastChanceWord = `${state.match.currentLetter}pricot`;
        const lastChanceResult = game.submitWord(currentId, lastChanceWord);
        expect(lastChanceResult.ok).toBe(true);

        game.submitVotes(otherIds[0], 'reject');
        game.submitVotes(otherIds[1], 'reject');

        state = game.getState();
        expect(state.match.eliminatedPlayerIds.includes(currentId)).toBe(true);
        expect(state.match.currentPlayerId).not.toBe(currentId);

        const duplicateAttempt = game.submitWord(state.match.currentPlayerId!, firstWord);
        expect(duplicateAttempt.ok).toBe(false);
        expect(duplicateAttempt.reason).toBe('duplicate');

        const invalidVote = game.submitVotes(state.match.currentPlayerId!, 'maybe');
        expect(invalidVote.ok).toBe(false);
        expect(invalidVote.reason).toBe('not_voting');

        const idSet = new Set([alex, bri, cal]);
        expect(idSet.has(currentId)).toBe(true);
      })
    );
  });

  it('accepts when majority votes accept', async () => {
    await withFakeTimers((_timers) =>
      withStubbedRandom(0, () => {
        const store = createPlayerStore();
        const first = store.joinPlayer({ name: 'First' }).playerId!;
        const second = store.joinPlayer({ name: 'Second' }).playerId!;

        const game = createGame({ playerStore: store });
        game.startRound(4000);

        let state = game.getState();
        const currentId = state.match.currentPlayerId!;
        const otherId = currentId === first ? second : first;
        const word = `${state.match.currentLetter}lpha`;

        const submit = game.submitWord(currentId, word);
        expect(submit.ok).toBe(true);

        const vote = game.submitVotes(otherId, 'accept');
        expect(vote.ok).toBe(true);

        state = game.getState();
        expect(state.match.state).toBe('active');
        expect(state.match.usedWords.length).toBe(1);
        expect(state.match.usedWords[0].word).toBe(word);
      })
    );
  });

  it('allows eliminated players to vote', async () => {
    await withFakeTimers((_timers) =>
      withStubbedRandom(0, () => {
        const store = createPlayerStore();
        const alex = store.joinPlayer({ name: 'Alex' }).playerId!;
        const bri = store.joinPlayer({ name: 'Bri' }).playerId!;
        const cal = store.joinPlayer({ name: 'Cal' }).playerId!;

        const game = createGame({ playerStore: store });
        game.startRound(5000);

        let state = game.getState();
        const firstPlayer = state.match.currentPlayerId!;
        const others = state.match.order.filter((id) => id !== firstPlayer);

        // Eliminate the first player
        eliminatePlayer(game, firstPlayer, others);

        state = game.getState();
        expect(state.match.eliminatedPlayerIds).toContain(firstPlayer);
        expect(state.match.state).toBe('active');

        // Now the second player submits a word
        const currentPlayer = state.match.currentPlayerId!;
        const activeOthers = state.match.order.filter(
          (id) => id !== currentPlayer && !state.match.eliminatedPlayerIds.includes(id)
        );

        const word = `${state.match.currentLetter}word`;
        game.submitWord(currentPlayer, word);

        state = game.getState();
        expect(state.match.state).toBe('voting');

        // The eliminated player should be able to vote
        const eliminatedVote = game.submitVotes(firstPlayer, 'accept');
        expect(eliminatedVote.ok).toBe(true);

        // The other active player also votes
        const activeVote = game.submitVotes(activeOthers[0], 'accept');
        expect(activeVote.ok).toBe(true);

        state = game.getState();
        expect(state.match.state).toBe('active');
        expect(state.match.usedWords.some((w) => w.word === word)).toBe(true);
      })
    );
  });

  it('auto-accepts word when vote timeout expires with no votes', async () => {
    await withFakeTimers((timers) =>
      withStubbedRandom(0, () => {
        const store = createPlayerStore();
        store.joinPlayer({ name: 'Alex' });
        store.joinPlayer({ name: 'Bri' });
        store.joinPlayer({ name: 'Cal' });

        const game = createGame({ playerStore: store });
        game.startRound(5000);

        let state = game.getState();
        const currentPlayer = state.match.currentPlayerId!;

        const word = `${state.match.currentLetter}word`;
        game.submitWord(currentPlayer, word);

        state = game.getState();
        expect(state.match.state).toBe('voting');
        expect(state.match.votes).not.toBeNull();
        expect(state.match.votes!.voteEndsAt).toBeDefined();

        // No one votes, advance time past the vote timeout
        timers.advance(6000);

        state = game.getState();
        // No votes were cast, so the word is auto-accepted to keep play
        // moving and the game should move to next turn
        expect(state.match.state).toBe('active');
        expect(state.match.usedWords.some((w) => w.word === word)).toBe(true);
        expect(state.match.currentPlayerId).not.toBe(currentPlayer);
      })
    );
  });

  it('auto-rejects when partial votes tie and timeout expires', async () => {
    await withFakeTimers((timers) =>
      withStubbedRandom(0, () => {
        const store = createPlayerStore();
        const alex = store.joinPlayer({ name: 'Alex' }).playerId!;
        const bri = store.joinPlayer({ name: 'Bri' }).playerId!;
        store.joinPlayer({ name: 'Cal' });

        const game = createGame({ playerStore: store });
        game.startRound(5000);

        let state = game.getState();
        const currentPlayer = state.match.currentPlayerId!;
        const voters = [alex, bri].filter((id) => id !== currentPlayer);

        const word = `${state.match.currentLetter}word`;
        game.submitWord(currentPlayer, word);

        state = game.getState();
        expect(state.match.state).toBe('voting');

        // Only one person votes to reject
        game.submitVotes(voters[0], 'reject');

        // Advance time past the vote timeout
        timers.advance(6000);

        state = game.getState();
        // 1 of 2 voters rejected, which is a tie and counts as rejection.
        // The first rejection grants a last chance rather than eliminating.
        expect(state.match.state).toBe('active');
        expect(state.match.lastChance).toBe(true);
        expect(state.match.usedWords.some((w) => w.word === word)).toBe(false);
        expect(state.match.currentPlayerId).toBe(currentPlayer);
      })
    );
  });

  it('ends an active match and transitions to idle', async () => {
    await withFakeTimers(() => {
      const store = createPlayerStore();
      store.joinPlayer({ name: 'Alex' });
      store.joinPlayer({ name: 'Bri' });

      const game = createGame({ playerStore: store });
      const start = game.startRound(5000);
      expect(start.ok).toBe(true);

      let state = game.getState();
      expect(state.match.state).toBe('active');

      const result = game.endGame();
      expect(result.ok).toBe(true);

      state = game.getState();
      expect(state.match.state).toBe('idle');
    });
  });

  it('ends a voting match and transitions to idle', async () => {
    await withFakeTimers(() => {
      const store = createPlayerStore();
      store.joinPlayer({ name: 'Alex' });
      store.joinPlayer({ name: 'Bri' });

      const game = createGame({ playerStore: store });
      game.startRound(5000);

      let state = game.getState();
      const currentPlayer = state.match.currentPlayerId!;
      const word = `${state.match.currentLetter}test`;
      game.submitWord(currentPlayer, word);

      state = game.getState();
      expect(state.match.state).toBe('voting');

      const result = game.endGame();
      expect(result.ok).toBe(true);

      state = game.getState();
      expect(state.match.state).toBe('idle');
    });
  });

  it('returns error when ending game that is already idle', async () => {
    await withFakeTimers(() => {
      const store = createPlayerStore();
      store.joinPlayer({ name: 'Alex' });

      const game = createGame({ playerStore: store });

      const state = game.getState();
      expect(state.match.state).toBe('idle');

      const result = game.endGame();
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('not_active');
    });
  });

  it('does not include late joiner in match order or active players', async () => {
    await withFakeTimers((_timers) =>
      withStubbedRandom(0, () => {
        const store = createPlayerStore();
        store.joinPlayer({ name: 'Alex' });
        store.joinPlayer({ name: 'Bri' });

        const game = createGame({ playerStore: store });
        game.startRound(5000);

        // Late joiner joins after round has started
        const late = store.joinPlayer({ name: 'Late' }).playerId!;

        const state = game.getState();
        expect(state.match.state).toBe('active');
        expect(state.match.order).not.toContain(late);
        expect(state.match.activePlayerIds).not.toContain(late);
        // But the player IS in the global player list
        expect(state.players.some((p) => p.id === late)).toBe(true);
      })
    );
  });

  it('rejects vote from late-joining player', async () => {
    await withFakeTimers((_timers) =>
      withStubbedRandom(0, () => {
        const store = createPlayerStore();
        store.joinPlayer({ name: 'Alex' });
        store.joinPlayer({ name: 'Bri' });

        const game = createGame({ playerStore: store });
        game.startRound(5000);

        // Late joiner joins after round has started
        const late = store.joinPlayer({ name: 'Late' }).playerId!;

        // Current player submits a word to enter voting
        let state = game.getState();
        const currentPlayer = state.match.currentPlayerId!;
        const word = `${state.match.currentLetter}word`;
        game.submitWord(currentPlayer, word);

        state = game.getState();
        expect(state.match.state).toBe('voting');

        // Late joiner tries to vote
        const voteResult = game.submitVotes(late, 'accept');
        expect(voteResult.ok).toBe(false);
        expect(voteResult.reason).toBe('not_eligible');
      })
    );
  });

  it('allows adding a custom category before starting', async () => {
    await withFakeTimers((_timers) => {
      const store = createPlayerStore();
      store.joinPlayer({ name: 'Alice' });

      const game = createGame({ playerStore: store });

      const result = game.addCategory('My Custom');
      expect(result.ok).toBe(true);
      expect(result.category).toBe('My Custom');

      const state = game.getState();
      expect(state.settings.categories).toContain('My Custom');
      expect(state.settings.selectedCategory).toBe('My Custom');
    });
  });

  it('clears pending timers when ending game', async () => {
    await withFakeTimers((timers) => {
      const store = createPlayerStore();
      store.joinPlayer({ name: 'Alex' });
      store.joinPlayer({ name: 'Bri' });

      let changeCount = 0;
      const game = createGame({
        playerStore: store,
        onStateChange: () => { changeCount++; },
      });

      game.startRound(5000);
      const beforeEnd = changeCount;

      game.endGame();

      // Advancing time should not trigger any more state changes
      // because the turn timer should have been cleared
      timers.advance(10000);
      expect(changeCount).toBe(beforeEnd + 1); // Only the endGame change
    });
  });

  describe('new elimination rules', () => {
    it('tracks accepted word counts in match scores', async () => {
      await withFakeTimers((_timers) =>
        withStubbedRandom(0, () => {
          const store = createPlayerStore();
          const p0 = store.joinPlayer({ name: 'P0' }).playerId!;
          const p1 = store.joinPlayer({ name: 'P1' }).playerId!;
          const p2 = store.joinPlayer({ name: 'P2' }).playerId!;

          const game = createGame({ playerStore: store });
          game.startRound(5000);

          acceptCurrentTurn(game);
          acceptCurrentTurn(game);

          const state = game.getState();
          expect(state.match.scores).toEqual({ [p0]: 0, [p1]: 1, [p2]: 1 });
        })
      );
    });

    it('declares the last player winner immediately when strictly ahead', async () => {
      await withFakeTimers((_timers) =>
        withStubbedRandom(0, () => {
          const store = createPlayerStore();
          const p0 = store.joinPlayer({ name: 'P0' }).playerId!;
          const p1 = store.joinPlayer({ name: 'P1' }).playerId!;
          const p2 = store.joinPlayer({ name: 'P2' }).playerId!;

          const game = createGame({ playerStore: store });
          game.startRound(5000);

          for (let round = 0; round < 3; round += 1) {
            for (let i = 0; i < 3; i += 1) acceptCurrentTurn(game);
          }
          eliminateCurrentPlayer(game); // P1 out at 3
          acceptCurrentTurn(game); // P2 to 4
          acceptCurrentTurn(game); // P0 to 4
          acceptCurrentTurn(game); // P2 to 5
          eliminateCurrentPlayer(game); // P0 out at 4 — P2 is strictly ahead

          const state = game.getState();
          expect(state.match.state).toBe('finished');
          expect(state.match.activePlayerIds.length).toBe(1);
          expect(state.match.winnerIds).toEqual([p2]);
          expect(state.match.winnerNames).toEqual(['P2']);
          expect(state.match.winnerId).toBe(p2);
          expect(state.match.scores[p2]).toBe(5);
        })
      );
    });

    it('requires the tied last player to accept a word to win', async () => {
      await withFakeTimers((_timers) =>
        withStubbedRandom(0, () => {
          const store = createPlayerStore();
          const p0 = store.joinPlayer({ name: 'P0' }).playerId!;
          const p1 = store.joinPlayer({ name: 'P1' }).playerId!;
          const p2 = store.joinPlayer({ name: 'P2' }).playerId!;

          const game = createGame({ playerStore: store });
          game.startRound(5000);

          for (let round = 0; round < 3; round += 1) {
            for (let i = 0; i < 3; i += 1) acceptCurrentTurn(game);
          }
          eliminateCurrentPlayer(game); // P1 out at 3
          acceptCurrentTurn(game); // P2 to 4
          acceptCurrentTurn(game); // P0 to 4
          eliminateCurrentPlayer(game); // P2 out at 4 — P0 is tied, game continues

          let state = game.getState();
          expect(state.match.state).toBe('active');
          expect(state.match.currentPlayerId).toBe(p0);
          expect(state.match.winnerId).toBeNull();
          expect(state.match.activePlayerIds).toEqual([p0]);
          expect(state.match.lastRevival).toBeNull();

          acceptCurrentTurn(game); // P0 to 5 — the winning word

          state = game.getState();
          expect(state.match.state).toBe('finished');
          expect(state.match.winnerIds).toEqual([p0]);
          expect(state.match.winnerNames).toEqual(['P0']);
        })
      );
    });

    it('revives everyone tied on the score when the last remaining player is rejected', async () => {
      await withFakeTimers((_timers) =>
        withStubbedRandom(0, () => {
          const store = createPlayerStore();
          const p0 = store.joinPlayer({ name: 'P0' }).playerId!;
          const p1 = store.joinPlayer({ name: 'P1' }).playerId!;
          const p2 = store.joinPlayer({ name: 'P2' }).playerId!;

          const game = createGame({ playerStore: store });
          game.startRound(5000);

          for (let round = 0; round < 3; round += 1) {
            for (let i = 0; i < 3; i += 1) acceptCurrentTurn(game);
          }
          eliminateCurrentPlayer(game); // P1 out at 3
          acceptCurrentTurn(game); // P2 to 4
          acceptCurrentTurn(game); // P0 to 4
          eliminateCurrentPlayer(game); // P2 out at 4 — P0 is tied and must play
          eliminateCurrentPlayer(game); // P0 out at 4 — no one made it through, all at 4 come back

          let state = game.getState();
          expect(state.match.state).toBe('revival-ready');
          expect(state.match.activePlayerIds).toEqual([p2, p0]);
          expect(state.match.eliminatedPlayerIds).toEqual([p1]);
          expect(state.match.currentPlayerId).toBeNull();
          expect(state.match.currentLetter).toBeNull();
          expect(state.match.winnerId).toBeNull();
          expect(state.match.revivalReadyPlayerIds).toEqual([]);
          expect(state.match.lastRevival).toEqual({
            id: expect.any(Number),
            wordNumber: 5,
            revivedPlayerIds: [p2, p0],
          });

          const notRevived = game.submitWord(p1, 'READY');
          expect(notRevived.ok).toBe(false);
          expect(notRevived.reason).toBe('not_revived');

          const invalidCommand = game.submitWord(p2, 'APPLE');
          expect(invalidCommand.ok).toBe(false);
          expect(invalidCommand.reason).toBe('invalid_command');

          const readyP2 = game.submitWord(p2, 'READY');
          expect(readyP2.ok).toBe(true);

          state = game.getState();
          expect(state.match.state).toBe('revival-ready');
          expect(state.match.revivalReadyPlayerIds).toEqual([p2]);

          const readyAgain = game.submitWord(p2, 'READY');
          expect(readyAgain.ok).toBe(false);
          expect(readyAgain.reason).toBe('already_ready');

          const readyP0 = game.submitWord(p0, 'READY');
          expect(readyP0.ok).toBe(true);

          state = game.getState();
          expect(state.match.state).toBe('active');
          expect(state.match.currentPlayerId).toBe(p2);
          expect(state.match.currentLetter).not.toBeNull();
          expect(state.match.revivalReadyPlayerIds).toEqual([p2, p0]);

          acceptCurrentTurn(game); // P2 to 5 — P0 is still in the round behind

          state = game.getState();
          expect(state.match.state).toBe('active');
          expect(state.match.currentPlayerId).toBe(p0);

          eliminateCurrentPlayer(game); // P0 out at 4 — P2 made it through alone

          state = game.getState();
          expect(state.match.state).toBe('finished');
          expect(state.match.winnerIds).toEqual([p2]);
          expect(state.match.winnerNames).toEqual(['P2']);
        })
      );
    });

    it('revives everyone tied on the score when the last remaining player times out', async () => {
      await withFakeTimers((timers) =>
        withStubbedRandom(0, () => {
          const store = createPlayerStore();
          const p0 = store.joinPlayer({ name: 'P0' }).playerId!;
          const p1 = store.joinPlayer({ name: 'P1' }).playerId!;
          const p2 = store.joinPlayer({ name: 'P2' }).playerId!;

          const game = createGame({ playerStore: store });
          game.startRound(5000);

          for (let round = 0; round < 3; round += 1) {
            for (let i = 0; i < 3; i += 1) acceptCurrentTurn(game);
          }
          eliminateCurrentPlayer(game); // P1 out at 3
          acceptCurrentTurn(game); // P2 to 4
          acceptCurrentTurn(game); // P0 to 4
          eliminateCurrentPlayer(game); // P2 out at 4 — P0 is tied and must play

          // P0 times out instead of submitting
          timers.advance(6000);

          const state = game.getState();
          expect(state.match.state).toBe('revival-ready');
          expect(state.match.activePlayerIds).toEqual([p2, p0]);
          expect(state.match.eliminatedPlayerIds).toEqual([p1]);
          expect(state.match.currentPlayerId).toBeNull();
          expect(state.match.revivalReadyPlayerIds).toEqual([]);
          expect(state.match.winnerId).toBeNull();
          expect(state.match.lastRevival).toEqual({
            id: expect.any(Number),
            wordNumber: 5,
            revivedPlayerIds: [p2, p0],
          });

          const readyP2 = game.submitWord(p2, 'READY');
          expect(readyP2.ok).toBe(true);

          let afterP2 = game.getState();
          expect(afterP2.match.state).toBe('revival-ready');
          expect(afterP2.match.revivalReadyPlayerIds).toEqual([p2]);

          const readyP0 = game.submitWord(p0, 'READY');
          expect(readyP0.ok).toBe(true);

          afterP2 = game.getState();
          expect(afterP2.match.state).toBe('active');
          expect(afterP2.match.currentPlayerId).toBe(p2);
        })
      );
    });

    it('rejects ready when the round is not in the revival-ready phase', async () => {
      await withFakeTimers((_timers) =>
        withStubbedRandom(0, () => {
          const store = createPlayerStore();
          store.joinPlayer({ name: 'P0' });
          store.joinPlayer({ name: 'P1' });

          const game = createGame({ playerStore: store });
          game.startRound(5000);

          const result = game.submitWord(store.getPlayerIds()[0], 'READY');
          expect(result.ok).toBe(false);
          expect(result.reason).toBe('not_turn');
        })
      );
    });

    it('finishes a solo round immediately', async () => {
      await withFakeTimers((_timers) =>
        withStubbedRandom(0, () => {
          const store = createPlayerStore();
          const solo = store.joinPlayer({ name: 'Solo' }).playerId!;

          const game = createGame({ playerStore: store });
          const start = game.startRound(5000);
          expect(start.ok).toBe(true);

          const state = game.getState();
          expect(state.match.state).toBe('finished');
          expect(state.match.winnerIds).toEqual([solo]);
          expect(state.match.winnerNames).toEqual(['Solo']);
        })
      );
    });
  });

  describe('getLifecycleStage', () => {
    it('is lobby before the game and playing through turns and votes', async () => {
      await withFakeTimers((_timers) =>
        withStubbedRandom(0, () => {
          const store = createPlayerStore();
          store.joinPlayer({ name: 'P0' });
          store.joinPlayer({ name: 'P1' });
          store.joinPlayer({ name: 'P2' });
          const game = createGame({ playerStore: store });
          expect(game.getLifecycleStage()).toBe('lobby');

          game.startRound(5000);
          expect(game.getPhase()).toBe('active');
          expect(game.getLifecycleStage()).toBe('playing');

          const state = game.getState();
          game.submitWord(state.match.currentPlayerId!, `${state.match.currentLetter}pple`);
          expect(game.getPhase()).toBe('voting');
          expect(game.getLifecycleStage()).toBe('playing');
        })
      );
    });

    it('is playing while tied players wait to be revived', async () => {
      await withFakeTimers((_timers) =>
        withStubbedRandom(0, () => {
          const store = createPlayerStore();
          store.joinPlayer({ name: 'P0' });
          store.joinPlayer({ name: 'P1' });
          store.joinPlayer({ name: 'P2' });
          const game = createGame({ playerStore: store });
          game.startRound(5000);

          for (let round = 0; round < 3; round += 1) {
            for (let i = 0; i < 3; i += 1) acceptCurrentTurn(game);
          }
          eliminateCurrentPlayer(game);
          acceptCurrentTurn(game);
          acceptCurrentTurn(game);
          eliminateCurrentPlayer(game);
          eliminateCurrentPlayer(game);

          expect(game.getPhase()).toBe('revival-ready');
          expect(game.getLifecycleStage()).toBe('playing');
        })
      );
    });

    it('is complete once one player is left standing', async () => {
      await withFakeTimers((_timers) =>
        withStubbedRandom(0, () => {
          const store = createPlayerStore();
          store.joinPlayer({ name: 'P0' });
          store.joinPlayer({ name: 'P1' });
          store.joinPlayer({ name: 'P2' });
          const game = createGame({ playerStore: store });
          game.startRound(5000);

          for (let round = 0; round < 3; round += 1) {
            for (let i = 0; i < 3; i += 1) acceptCurrentTurn(game);
          }
          eliminateCurrentPlayer(game);
          acceptCurrentTurn(game);
          acceptCurrentTurn(game);
          acceptCurrentTurn(game);
          eliminateCurrentPlayer(game);

          expect(game.getPhase()).toBe('finished');
          expect(game.getLifecycleStage()).toBe('complete');
        })
      );
    });
  });

  describe('holding the game up', () => {
    /**
     * Play P0, P1 and P2 to a revival in which P2 and P0 come back.
     * @returns The game, an eject function and the player ids.
     */
    function playToRevival() {
      const store = createPlayerStore();
      const [p0, p1, p2] = ['P0', 'P1', 'P2'].map((name) => store.joinPlayer({ name }).playerId!);
      const game = createGame({ playerStore: store });
      game.startRound(5000);
      for (let round = 0; round < 3; round += 1) {
        for (let i = 0; i < 3; i += 1) acceptCurrentTurn(game);
      }
      eliminateCurrentPlayer(game);
      acceptCurrentTurn(game);
      acceptCurrentTurn(game);
      eliminateCurrentPlayer(game);
      eliminateCurrentPlayer(game);
      const eject = (playerId: string) => {
        store.removePlayer(playerId);
        game.removePlayer(playerId);
      };
      return { game, eject, p0, p1, p2 };
    }

    it('waits on nobody during a turn, which has its own timer', async () => {
      await withFakeTimers(() =>
        withStubbedRandom(0, () => {
          const store = createPlayerStore();
          ['P0', 'P1'].forEach((name) => store.joinPlayer({ name }));
          const game = createGame({ playerStore: store });
          game.startRound(5000);

          expect(game.getWaitingOn()).toEqual([]);
        })
      );
    });

    it('waits on revived players who are not ready', async () => {
      await withFakeTimers(() =>
        withStubbedRandom(0, () => {
          const { game, p0, p2 } = playToRevival();
          expect(game.getState().match.state).toBe('revival-ready');
          expect(game.getWaitingOn().sort()).toEqual([p0, p2].sort());

          game.submitWord(p2, 'READY');

          expect(game.getWaitingOn()).toEqual([p0]);
        })
      );
    });

    it('carries on without an ejected revived player who was not ready', async () => {
      await withFakeTimers(() =>
        withStubbedRandom(0, () => {
          const { game, eject, p0, p2 } = playToRevival();
          game.submitWord(p2, 'READY');

          eject(p0);

          const state = game.getState();
          expect(state.match.state).not.toBe('revival-ready');
          expect(state.match.order).not.toContain(p0);
          expect(state.match.activePlayerIds).toEqual([p2]);
          expect(state.match.scores[p0]).toBeUndefined();
          expect(game.getWaitingOn()).toEqual([]);
        })
      );
    });
  });
});

