import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { PlayerResults } from '../components/PlayerResults';
import type { PlayerWordResult } from '@lancade/shared';

const accepted: PlayerWordResult = {
  word: 'Apple',
  category: 'Animals',
  status: 'accepted',
  blockedByName: null,
  downvotedByNames: [],
};

const downvotedAccepted: PlayerWordResult = {
  word: 'Banana',
  category: 'Food',
  status: 'accepted',
  blockedByName: null,
  downvotedByNames: ['Bob', 'Carol'],
};

const votedOut: PlayerWordResult = {
  word: 'Cherry',
  category: 'Food',
  status: 'voted_out',
  blockedByName: null,
  downvotedByNames: ['Bob'],
};

const blocked: PlayerWordResult = {
  word: 'Dates',
  category: 'Food',
  status: 'rejected',
  blockedByName: 'Dave',
  downvotedByNames: [],
};

const invalid: PlayerWordResult = {
  word: 'Eggplant',
  category: 'Food',
  status: 'rejected',
  blockedByName: null,
  downvotedByNames: [],
};

/**
 * The words in the order they're listed.
 * @returns Each row's word.
 */
function listedWords() {
  return screen.getAllByRole('listitem').map((row) => row.querySelector('.player-results-word')?.textContent);
}

describe('PlayerResults', () => {
  it('lists the scored words first, then the rest, each in the order played', () => {
    render(<PlayerResults words={[votedOut, accepted, blocked, downvotedAccepted]} />);
    expect(listedWords()).toEqual(['Apple', 'Banana', 'Cherry', 'Dates']);
  });

  it('says how many words scored', () => {
    render(<PlayerResults words={[votedOut, accepted, blocked, downvotedAccepted]} />);
    expect(screen.getByText('2 of 4 words scored')).toBeInTheDocument();
  });

  it('ticks a scored word, noting anyone who voted against it', () => {
    render(<PlayerResults words={[accepted, downvotedAccepted]} />);
    const [apple, banana] = screen.getAllByRole('listitem');
    expect(within(apple).getByLabelText('Scored')).toBeInTheDocument();
    expect(within(banana).getByText('Bob and Carol voted against')).toBeInTheDocument();
  });

  it('says who rejected a word voted out', () => {
    render(<PlayerResults words={[{ ...votedOut, downvotedByNames: ['Bob', 'Carol', 'Dave'] }]} />);
    expect(screen.getByText('Rejected by Bob, Carol and Dave')).toBeInTheDocument();
  });

  it('says who took a word first', () => {
    render(<PlayerResults words={[blocked]} />);
    expect(screen.getByText('Taken by Dave')).toBeInTheDocument();
  });

  it("says when a word wasn't accepted for another reason", () => {
    render(<PlayerResults words={[invalid]} />);
    expect(screen.getByText('Not accepted')).toBeInTheDocument();
  });

  it('shows the category under each word only when showCategory is set', () => {
    const { rerender } = render(<PlayerResults words={[accepted]} />);
    expect(screen.queryByText('Animals')).not.toBeInTheDocument();
    rerender(<PlayerResults words={[accepted]} showCategory />);
    expect(screen.getByText('Animals')).toBeInTheDocument();
  });

  it('renders a fallback when there are no words', () => {
    render(<PlayerResults words={[]} />);
    expect(screen.getByText('No words this round.')).toBeInTheDocument();
  });
});
