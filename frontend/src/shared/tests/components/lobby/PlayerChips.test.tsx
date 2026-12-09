import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PlayerChips, placeBubble } from '../../../components/lobby/PlayerChips';

const players = [{ id: 'a', name: 'Jo' }, { id: 'b', name: 'Priya' }, { id: 'c', name: 'Max' }];

describe('PlayerChips', () => {
  it('shows each player in their colour, marking anyone away', () => {
    const { container } = render(<PlayerChips players={players} colours={{ a: 1 }} offlineIds={['c']} />);
    expect(container.querySelector('.player-avatar')).toHaveClass('player-avatar-1');
    expect(screen.getByText('Max').closest('button')).toHaveTextContent('away');
    expect(screen.getByText('Jo').closest('button')).not.toHaveTextContent('away');
  });

  it('labels the Game Master', () => {
    render(<PlayerChips players={players} colours={{}} offlineIds={[]} gameMasterId="b" />);
    expect(screen.getByText('Priya').closest('button')).toHaveTextContent('Game Master');
    expect(screen.getAllByText('Game Master')).toHaveLength(1);
  });

  it('offers Eject under a tapped player, and ejects them', () => {
    const onEject = vi.fn();
    render(<PlayerChips players={players} colours={{}} offlineIds={[]} onEject={onEject} />);
    fireEvent.click(screen.getByText('Priya'));
    fireEvent.click(screen.getByRole('button', { name: 'Eject' }));
    expect(onEject).toHaveBeenCalledWith('b');
    expect(screen.queryByRole('button', { name: 'Eject' })).toBeNull();
  });

  it('hides Eject when the player is tapped again', () => {
    render(<PlayerChips players={players} colours={{}} offlineIds={[]} onEject={() => {}} />);
    fireEvent.click(screen.getByText('Jo'));
    expect(screen.getByText('Jo').closest('button')).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByText('Jo'));
    expect(screen.queryByRole('button', { name: 'Eject' })).toBeNull();
  });

  it('hides Eject when that player leaves', () => {
    const { rerender } = render(<PlayerChips players={players} colours={{}} offlineIds={[]} onEject={() => {}} />);
    fireEvent.click(screen.getByText('Max'));
    rerender(<PlayerChips players={players.slice(0, 2)} colours={{}} offlineIds={[]} onEject={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Eject' })).toBeNull();
  });

  it('cannot be tapped where nobody may be ejected', () => {
    render(<PlayerChips players={players} colours={{}} offlineIds={[]} />);
    expect(screen.getByText('Jo').closest('button')).toBeDisabled();
  });
});

describe('placeBubble', () => {
  /**
   * Lay chips out in rows: each entry is [top, left, width].
   * @param boxes Where each chip sits.
   */
  function layout(boxes: [number, number, number][]) {
    const box = document.createElement('div');
    boxes.forEach(([top, left, width], index) => {
      const chip = document.createElement('button');
      chip.dataset.chip = `p${index}`;
      Object.defineProperties(chip, { offsetTop: { value: top }, offsetLeft: { value: left }, offsetWidth: { value: width } });
      box.appendChild(chip);
    });
    return box;
  }

  it("goes after the last chip in the tapped chip's row, pointing at the tapped chip", () => {
    const box = layout([[0, 0, 80], [0, 90, 60], [0, 160, 70], [40, 0, 90]]);
    expect(placeBubble(box, 'p1')).toEqual({ afterIndex: 2, centre: 120 });
  });

  it('goes after a chip alone on the last row', () => {
    const box = layout([[0, 0, 80], [40, 0, 90]]);
    expect(placeBubble(box, 'p1')).toEqual({ afterIndex: 1, centre: 45 });
  });

  it('finds nothing for someone who has gone', () => {
    expect(placeBubble(layout([[0, 0, 80]]), 'p7')).toBeNull();
  });
});
