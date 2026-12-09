import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { ResultsPanel } from '../components/ResultsPanel';
import { renderWithColours, avatarsIn } from '../../shared/tests/renderWithColours';

describe('ResultsPanel', () => {
  it('shows who matched each word, each in their party colour', () => {
    const { container } = renderWithColours(
      <ResultsPanel result={{
        groups: [
          { word: 'Apple', playerIds: ['a', 'b'], playerNames: ['Sam', 'Jo'], points: 2 },
          { word: 'Pear', playerIds: ['c'], playerNames: ['Max'], points: 0 },
        ],
        scoreChanges: {},
      }} />,
      { a: 1, b: 2, c: 3 },
    );
    expect(avatarsIn(container)).toEqual(['S:player-avatar-1', 'J:player-avatar-2', 'M:player-avatar-3']);
    expect(screen.getByText('+2 each')).toBeInTheDocument();
    expect(screen.getByText('No points')).toBeInTheDocument();
  });
});
