import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { PlayerAvatar } from '../../components/PlayerAvatar';
import { renderWithColours } from '../renderWithColours';

describe('PlayerAvatar', () => {
  it('shows the first letter of the name, in capitals', () => {
    const { container } = render(<PlayerAvatar name="  priya" colour={1} />);
    expect(container.textContent).toBe('P');
  });

  it('is shown in the player\'s colour', () => {
    const { container } = render(<PlayerAvatar name="Jo" colour={3} />);
    expect(container.firstElementChild).toHaveClass('player-avatar', 'player-avatar-3');
  });

  it('has no colour for someone who has left', () => {
    const { container } = render(<PlayerAvatar name="Max" />);
    expect(container.firstElementChild?.className).toBe('player-avatar');
  });

  it('is hidden from screen readers, which read the name beside it', () => {
    const { container } = render(<PlayerAvatar name="Max" colour={0} />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it("looks up the player's party colour from their ID", () => {
    const { container } = renderWithColours(<PlayerAvatar name="Jo" playerId="p2" />, { p2: 5 });
    expect(container.firstElementChild).toHaveClass('player-avatar-5');
  });

  it('uses colour 0 from the party colours, not grey', () => {
    const { container } = renderWithColours(<PlayerAvatar name="Jo" playerId="p2" />, { p2: 0 });
    expect(container.firstElementChild).toHaveClass('player-avatar-0');
  });

  it('is grey when the ID has no party colour, as for someone who has left', () => {
    const { container } = renderWithColours(<PlayerAvatar name="Max" playerId="gone" />, { p2: 5 });
    expect(container.firstElementChild?.className).toBe('player-avatar');
  });

  it('prefers a colour it is given over the party colours', () => {
    const { container } = renderWithColours(<PlayerAvatar name="Jo" colour={1} playerId="p2" />, { p2: 5 });
    expect(container.firstElementChild).toHaveClass('player-avatar-1');
  });
});
