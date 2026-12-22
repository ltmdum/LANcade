import crypto from 'crypto';
import type { Card, Rank, Suit } from '@lancade/shared';

/** All four suits. */
const SUITS: Suit[] = ['hearts', 'diamonds', 'clubs', 'spades'];

/** All thirteen ranks in order. */
const RANKS: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** Map from rank to numeric value (A=1, J=11, Q=12, K=13). */
const RANK_VALUES: Record<Rank, number> = {
  A: 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7,
  '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13,
};

/**
 * Create a standard 52-card deck.
 * @returns Array of 52 cards.
 */
export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ suit, rank, value: RANK_VALUES[rank] });
    }
  }
  return deck;
}

/**
 * Fisher-Yates shuffle using crypto-secure randomness.
 * Mutates and returns the array.
 * @param array Array to shuffle in place.
 * @returns The shuffled array.
 */
export function shuffle<T>(array: T[]): T[] {
  for (let i = array.length - 1; i > 0; i--) {
    const bytes = crypto.randomBytes(4);
    const j = bytes.readUInt32BE(0) % (i + 1);
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

/**
 * Deal cards from a deck to a set of player IDs.
 * @param deck Deck to deal from (mutated — cards are removed).
 * @param playerIds Players to deal to.
 * @param cardsPerPlayer Number of cards each player receives.
 * @returns Map of playerId to their dealt cards.
 */
export function dealCards(
  deck: Card[],
  playerIds: string[],
  cardsPerPlayer: number,
): Map<string, Card[]> {
  const hands = new Map<string, Card[]>();
  for (const id of playerIds) {
    hands.set(id, deck.splice(0, cardsPerPlayer));
  }
  return hands;
}
