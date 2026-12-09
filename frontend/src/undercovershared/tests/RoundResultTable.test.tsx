import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { RoundResultTable } from '../components/RoundResultTable';
import { renderWithColours, avatarsIn } from '../../shared/tests/renderWithColours';

describe('RoundResultTable', () => {
  it('shows each player in their party colour, and marks the agent', () => {
    const { container } = renderWithColours(
      <RoundResultTable rows={[
        { id: 'a', name: 'Sam', isUndercover: false, clues: [{ text: 'bark', displayed: true }], votedFor: 'Jo' },
        { id: 'b', name: 'Jo', isUndercover: true, clues: [{ text: 'purr', displayed: true }], votedFor: null },
      ]} />,
      { a: 2, b: 5 },
    );
    expect(avatarsIn(container)).toEqual(['S:player-avatar-2', 'J:player-avatar-5']);
    expect(screen.getByText('(Agent)', { exact: false })).toBeInTheDocument();
  });
});
