import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { TradesList } from '../components/TradesList';
import { OrderbookLadder } from '../components/OrderbookLadder';
import { OtherPlayersCards } from '../components/OtherPlayersCards';
import { Leaderboard } from '../components/Leaderboard';
import { renderWithColours } from '../../shared/tests/renderWithColours';

const colours = { a: 2, b: 6 };

describe("Trading Exchange shows players in their party colours", () => {
  it('in the trades list, for the buyer and the seller', () => {
    renderWithColours(
      <TradesList title="Market Trades" trades={[
        { buyerId: 'a', buyerName: 'Priya', sellerId: 'b', sellerName: 'Kai', price: 30, timestamp: 1 },
      ]} />,
      colours,
    );
    expect(screen.getByText('Priya')).toHaveClass('player-text-2');
    expect(screen.getByText('Kai')).toHaveClass('player-text-6');
  });

  it('in the orderbook, for each initial', () => {
    renderWithColours(
      <OrderbookLadder orders={[
        { playerId: 'a', playerName: 'Priya', bid: 20, offer: null },
        { playerId: 'b', playerName: 'Kai', bid: null, offer: 25 },
      ]} />,
      colours,
    );
    expect(screen.getByText('P')).toHaveClass('player-text-2');
    expect(screen.getByText('K')).toHaveClass('player-text-6');
  });

  it("above other players' cards", () => {
    renderWithColours(
      <OtherPlayersCards playerCards={{ a: [], b: [] }} playerNames={{ a: 'Priya', b: 'Kai' }}
        revealedCount={1} currentPlayerId="a" participants={['a', 'b']} />,
      colours,
    );
    expect(screen.getByText('Kai')).toHaveClass('player-text-6');
  });

  it('in the final results, matching their avatar', () => {
    renderWithColours(
      <Leaderboard leaderboard={[{ playerId: 'b', playerName: 'Kai', pnl: 4 }]} winnerIds={['b']} trueValue={null} />,
      colours,
    );
    expect(screen.getByText(/Kai/)).toHaveClass('player-text-6');
  });

  it('leaves a player who has left in the normal text colour', () => {
    renderWithColours(
      <TradesList title="Market Trades" trades={[
        { buyerId: 'gone', buyerName: 'Max', sellerId: 'b', sellerName: 'Kai', price: 30, timestamp: 1 },
      ]} />,
      colours,
    );
    expect(screen.getByText('Max').className).not.toMatch(/player-text/);
  });
});
