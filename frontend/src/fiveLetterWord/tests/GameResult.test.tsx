import { describe, it, expect } from 'vitest';
import { GameResult } from '../components/GameResult';
import { renderWithColours, avatarsIn } from '../../shared/tests/renderWithColours';

describe('GameResult', () => {
  it('shows each player on the leaderboard in their party colour', () => {
    const { container } = renderWithColours(
      <GameResult
        winnerId="a" winnerName="Sam" targetWord="CRANE" currentPlayerId="b" playerStates={[]}
        finishOrder={[
          { playerId: 'a', playerName: 'Sam', solvedAtRow: 3, solved: true },
          { playerId: 'b', playerName: 'Jo', solvedAtRow: null, solved: false },
        ]}
      />,
      { a: 4, b: 1 },
    );
    expect(avatarsIn(container)).toEqual(['S:player-avatar-4', 'J:player-avatar-1']);
  });
});
