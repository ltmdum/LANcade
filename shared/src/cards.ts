/** Suits in a standard 52-card deck. */
export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';

/** Ranks in a standard 52-card deck. */
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

/** A single playing card with its suit, rank, and numeric value. */
export interface Card {
  suit: Suit;
  rank: Rank;
  value: number;
}
