import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { VoteResultsPanel } from '../components/VoteResultsPanel';
import { renderWithColours, avatarsIn } from '../../shared/tests/renderWithColours';

describe('VoteResultsPanel', () => {
  it("shows each player's original word beside them in their party colour", () => {
    const { container } = renderWithColours(
      <VoteResultsPanel
        claims={[{
          claimantId: 'a', claimantName: 'Sam', claimantWord: 'Sofa', targetWord: 'Couch', targetPlayerIds: ['b'],
          votes: { c: 'accept' }, resolved: true, accepted: true, isMutual: false,
          involvedPlayers: { a: 'Sofa', b: 'Couch' },
        }]}
        playerLookup={{ a: 'Sam', b: 'Jo', c: 'Max' }}
        onShowResults={vi.fn()} isGameMaster={false} gameMasterStatus=""
      />,
      { a: 0, b: 4 },
    );
    expect(avatarsIn(container)).toEqual(['S:player-avatar-0', 'J:player-avatar-4']);
    expect(screen.getByText('Accepted')).toBeInTheDocument();
  });
});
