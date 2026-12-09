import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { ScoreBoard } from '../../components/ScoreBoard';
import { renderWithColours, avatarsIn } from '../renderWithColours';

const players = [{ id: 'a', name: 'Sam' }, { id: 'b', name: 'Jo' }, { id: 'c', name: 'Max' }];

describe('ScoreBoard', () => {
  it('shows each player in their party colour, highest score first', () => {
    const { container } = renderWithColours(
      <ScoreBoard title="Scores" players={players} scores={{ a: 1, b: 5, c: 3 }} />,
      { a: 2, b: 0, c: 7 },
    );
    expect(avatarsIn(container)).toEqual(['J:player-avatar-0', 'M:player-avatar-7', 'S:player-avatar-2']);
  });

  it('shows a player who has left in grey', () => {
    const { container } = renderWithColours(
      <ScoreBoard title="Scores" players={players.slice(0, 1)} scores={{ a: 1 }} />,
      {},
    );
    expect(avatarsIn(container)).toEqual(['S:player-avatar']);
  });

  it('marks the target score, points this round and players who are out', () => {
    renderWithColours(
      <ScoreBoard title="Scores" players={players} scores={{ a: 4, b: 2 }} targetScore={10}
        roundPoints={{ a: 2 }} ineligiblePlayerIds={['c']} winnerIds={['a']} />,
      {},
    );
    expect(screen.getByText('First to 10 wins!')).toBeInTheDocument();
    expect(screen.getByText('+2')).toBeInTheDocument();
    expect(screen.getByText(/Max \(out\)/)).toBeInTheDocument();
    expect(screen.getByText(/Sam/).closest('li')).toHaveClass('live-scoreboard-row--winner');
  });
});
