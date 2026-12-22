import type { TelepathyState, TelepathyGameState, LifecycleStage, GameReply, WordReply } from '@lancade/shared';
import { createGameBase } from '../shared/stores/game-base.js';
import { realClock, type Clock } from '../shared/utils/clock.js';

/** Lifecycle stage for each phase. Each level is a round. */
const STAGE_BY_PHASE: Record<TelepathyGameState['phase'], LifecycleStage> = {
  idle: 'lobby',
  playing: 'playing',
  lost: 'between-rounds',
  round_complete: 'between-rounds',
  won: 'complete',
};

interface TelepathyOptions {
  clock?: Clock;
  onStateChange?: () => void;
  playerStore?: import('../shared/stores/player-store.js').PlayerStore;
}

interface LossDetails {
  placedByPlayerId: string;
  placedCard: number;
  blockedByPlayerId: string;
  blockedCard: number;
}

const TOTAL_CARDS = 100;

function shuffleArray<T>(arr: T[]): T[] {
  const shuffled = [...arr];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Create a Telepathy game instance.
 * @param options Game options.
 * @returns Game instance.
 */
export function createGame(options: TelepathyOptions) {
  const { onStateChange } = options;
  const clock = options.clock ?? realClock;
  const base = createGameBase({ playerStore: options.playerStore });

  let phase: TelepathyGameState['phase'] = 'idle';
  let round = 1;
  let targetRound = 1;
  let startingRound: number | null = null;
  let hands: Record<string, number[]> = {};
  let lastPlaced: number | null = null;
  let totalPlaced = 0;
  let totalCardsInRound = 0;
  let lossDetails: LossDetails | null = null;

  function computeDefaultStartingRound(playerCount: number): number {
    return Math.max(2, 10 - playerCount);
  }

  function getStartingRound(): number {
    if (startingRound !== null) return startingRound;
    return computeDefaultStartingRound(base.playerStore.listPlayers().length);
  }

  function notify() {
    onStateChange?.();
  }

  /**
   * The final level: the highest at which every player can be dealt that
   * many cards from the deck. Players may join between levels, so this is
   * worked out again at the start of every level.
   * @returns Final level for the current number of players.
   */
  function computeTargetRound(): number {
    return Math.floor(TOTAL_CARDS / base.playerStore.listPlayers().length);
  }

  function dealCards(r: number) {
    const deck = shuffleArray(Array.from({ length: TOTAL_CARDS }, (_, i) => i + 1));
    const players = base.playerStore.listPlayers();
    const newHands: Record<string, number[]> = {};
    let cardIndex = 0;

    for (const player of players) {
      const hand: number[] = [];
      for (let i = 0; i < r; i++) {
        if (cardIndex < deck.length) {
          hand.push(deck[cardIndex++]);
        }
      }
      hand.sort((a, b) => a - b);
      newHands[player.id] = hand;
    }

    return newHands;
  }

  /**
   * Get the game's lifecycle stage.
   * @returns Lifecycle stage for the current phase state.
   */
  function getLifecycleStage(): LifecycleStage {
    return STAGE_BY_PHASE[phase];
  }

  function getState(): Omit<TelepathyState, 'game' | 'games'> {
    return {
      serverTime: clock.now(),
      players: base.playerStore.listPlayers(),
      settings: base.categoryManager.getSettings(),
      gameSettings: { startingRound: getStartingRound() },
      telepathy: {
        phase,
        round,
        targetRound,
        lastPlaced,
        totalPlaced,
        totalCardsInRound,
        hands: phase === 'playing' ? hands : null,
        lossDetails: lossDetails
          ? {
            ...lossDetails,
            placedByName: base.playerStore.getPlayerName(lossDetails.placedByPlayerId),
            blockedByName: base.playerStore.getPlayerName(lossDetails.blockedByPlayerId),
            round,
          }
          : null,
      },
    };
  }

  /**
   * Telepathy never waits on anyone: holding a card is part of play.
   * @returns No players.
   */
  function getWaitingOn(): string[] {
    return [];
  }

  /**
   * Take an ejected player out of the game. Nothing to drop: each level deals
   * from the players who remain, and nobody is ejected mid-level because the
   * game never waits on anyone.
   * @param _playerId The ejected player's identifier.
   * @returns False: the round never ends early.
   */
  function removePlayer(_playerId: string): boolean {
    return false;
  }

  /**
   * Join a player. Players only ever join between levels or outside a game,
   * so they are dealt in from the next level.
   * @param payload Name and the player's ID.
   * @returns Join result.
   */
  function joinPlayer(payload: { name?: string; playerId?: string }) {
    const result = base.playerStore.joinPlayer(payload);
    if (result.ok) notify();
    return result;
  }

  function startRound(_durationMs: number) {
    const players = base.playerStore.listPlayers();
    if (players.length < 2) {
      return { ok: false as const, reason: 'Need at least 2 players.' };
    }

    targetRound = computeTargetRound();
    round = Math.max(1, Math.min(getStartingRound(), targetRound));
    lossDetails = null;
    lastPlaced = null;
    totalPlaced = 0;
    totalCardsInRound = players.length * round;
    hands = dealCards(round);
    phase = 'playing';

    notify();
    return { ok: true as const };
  }

  function handleAction(playerId: string, action: unknown): GameReply {
    if (!action || typeof action !== 'object' || !('type' in action)) {
      return { ok: false as const, reason: 'unknown_action' };
    }

    const { type } = action as { type: string };

    if (type === 'place') {
      if (phase !== 'playing') {
        return { ok: false as const, reason: 'not_playing' };
      }

      const hand = hands[playerId];
      if (!hand || hand.length === 0) {
        return { ok: false as const, reason: 'no_cards' };
      }

      const placedCard = hand[0];

      let blockedByPlayerId: string | null = null;
      let blockedCard = Infinity;
      for (const [pid, otherHand] of Object.entries(hands)) {
        if (pid === playerId || otherHand.length === 0) continue;
        const theirLowest = Math.min(...otherHand);
        if (theirLowest < placedCard && theirLowest < blockedCard) {
          blockedByPlayerId = pid;
          blockedCard = theirLowest;
        }
      }

      if (blockedByPlayerId !== null) {
        phase = 'lost';
        lossDetails = {
          placedByPlayerId: playerId,
          placedCard,
          blockedByPlayerId,
          blockedCard,
        };
        notify();
        return { ok: false as const, reason: 'round_lost' };
      }

      hand.shift();
      lastPlaced = placedCard;
      totalPlaced++;

      if (totalPlaced >= totalCardsInRound) {
        if (round >= targetRound) {
          phase = 'won';
          hands = {};
        } else {
          phase = 'round_complete';
        }
      }

      notify();
      return { ok: true as const };
    }

    if (type === 'progress') {
      if (phase !== 'lost' && phase !== 'round_complete') {
        return { ok: false as const, reason: 'not_lost' };
      }

      const nextRound = phase === 'round_complete' ? round + 1 : round - 1;
      targetRound = computeTargetRound();
      round = Math.max(1, Math.min(nextRound, targetRound));

      lossDetails = null;
      lastPlaced = null;
      totalPlaced = 0;
      totalCardsInRound = base.playerStore.listPlayers().length * round;
      hands = dealCards(round);
      phase = 'playing';

      notify();
      return { ok: true as const };
    }

    return { ok: false as const, reason: 'unknown_action' };
  }

  function updateSettings(settings: Record<string, number>): GameReply {
    if (typeof settings.startingRound === 'number') {
      startingRound = Math.max(1, settings.startingRound);
      notify();
    }
    return { ok: true as const };
  }

  function submitWord(): WordReply {
    return { ok: false as const, reason: 'not_supported' };
  }

  function submitVotes(): GameReply {
    return { ok: false as const, reason: 'not_supported' };
  }

  function endGame(): GameReply {
    phase = 'idle';
    round = 1;
    targetRound = 1;
    hands = {};
    lastPlaced = null;
    totalPlaced = 0;
    totalCardsInRound = 0;
    lossDetails = null;
    notify();
    return { ok: true as const };
  }

  function dispose() {
    // No timers or resources to clean up
  }

  return {
    getLifecycleStage,
    getState,
    joinPlayer,
    removePlayer,
    getWaitingOn,
    startRound,
    submitWord,
    submitVotes,
    handleAction,
    updateSettings,
    endGame,
    dispose,
    get hands() { return hands; },
    set hands(val) { hands = val; },
    get phase() { return phase; },
    set phase(val) { phase = val; },
    get round() { return round; },
    set round(val) { round = val; },
    get targetRound() { return targetRound; },
    set targetRound(val) { targetRound = val; },
    get totalCardsInRound() { return totalCardsInRound; },
    set totalCardsInRound(val) { totalCardsInRound = val; },
    get totalPlaced() { return totalPlaced; },
    set totalPlaced(val) { totalPlaced = val; },
    get lossDetails() { return lossDetails; },
    set lossDetails(val) { lossDetails = val; },
  };
}
