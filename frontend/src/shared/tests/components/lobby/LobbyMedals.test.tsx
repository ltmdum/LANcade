import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LobbyMedals } from '../../../components/lobby/LobbyMedals';

const medals = (gold: number, silver: number, bronze: number) => ({ gold, silver, bronze, total: gold + silver + bronze });

describe('LobbyMedals', () => {
  it('shows nothing before the first medal', () => {
    const { container } = render(<LobbyMedals tally={{ Sam: medals(0, 0, 0) }} players={[]} colours={{}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lists medal winners, most golds first', () => {
    render(<LobbyMedals tally={{ Jo: medals(0, 2, 0), Sam: medals(1, 0, 0), Max: medals(0, 2, 1) }} players={[{ id: 'a', name: 'Jo' }, { id: 'b', name: 'Sam' }, { id: 'c', name: 'Max' }]} colours={{}} />);
    const rows = screen.getAllByRole('row').slice(1); // each row: initial, name, gold, silver, bronze
    expect(rows.map((row) => row.textContent)).toEqual(['SSam100', 'MMax021', 'JJo020']);
  });

  it('keeps the medals of someone who left, faded', () => {
    render(<LobbyMedals tally={{ Priya: medals(1, 0, 0) }} players={[]} colours={{}} />);
    const row = screen.getByText('Priya').closest('tr');
    expect(row).toHaveClass('lobby-medals-left');
    expect(row).toHaveTextContent('left');
  });

  it('shows people who are here in their colour', () => {
    const { container } = render(<LobbyMedals tally={{ Jo: medals(1, 0, 0) }} players={[{ id: 'a', name: 'Jo' }]} colours={{ a: 5 }} />);
    expect(container.querySelector('.player-avatar')).toHaveClass('player-avatar-5');
    expect(screen.getByText('Jo').closest('tr')).not.toHaveClass('lobby-medals-left');
  });
});
