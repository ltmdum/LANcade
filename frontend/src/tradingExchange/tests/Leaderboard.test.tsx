import { describe, it, expect } from 'vitest';
import { Leaderboard } from '../components/Leaderboard';
import { renderWithColours, avatarsIn } from '../../shared/tests/renderWithColours';

describe('Leaderboard', () => {
  it('shows each player in the final results in their party colour', () => {
    const { container } = renderWithColours(
      <Leaderboard
        leaderboard={[{ playerId: 'a', playerName: 'Priya', pnl: 12 }, { playerId: 'b', playerName: 'Kai', pnl: -3 }]}
        winnerIds={['a']} trueValue={40} playerColours={{}}
      />,
      { a: 3, b: 6 },
    );
    expect(avatarsIn(container)).toEqual(['P:player-avatar-3', 'K:player-avatar-6']);
  });
});
