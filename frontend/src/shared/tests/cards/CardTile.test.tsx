import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CardTile } from '../../cards/CardTile';

describe('CardTile', () => {
  it('shows the rank and suit symbol, red for hearts and diamonds and black for clubs and spades', () => {
    render(
      <>
        <CardTile card={{ suit: 'diamonds', rank: '10', value: 10 }} />
        <CardTile card={{ suit: 'spades', rank: 'Q', value: 12 }} />
      </>,
    );
    expect(screen.getByText('10♦')).toHaveClass('card-tile--red');
    expect(screen.getByText('Q♠')).toHaveClass('card-tile--black');
  });
});
