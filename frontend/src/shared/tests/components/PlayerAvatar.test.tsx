import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { PlayerAvatar } from '../../components/PlayerAvatar';

describe('PlayerAvatar', () => {
  it('shows the first letter of the name, in capitals', () => {
    const { container } = render(<PlayerAvatar name="  priya" colour={1} />);
    expect(container.textContent).toBe('P');
  });

  it('is shown in the player\'s colour', () => {
    const { container } = render(<PlayerAvatar name="Jo" colour={3} />);
    expect(container.firstElementChild).toHaveClass('player-avatar', 'player-avatar-3');
  });

  it('is shown in LANcade cyan for the viewer, whatever their colour', () => {
    const { container } = render(<PlayerAvatar name="Sam" colour={2} isYou />);
    expect(container.firstElementChild).toHaveClass('player-avatar-you');
    expect(container.firstElementChild).not.toHaveClass('player-avatar-2');
  });

  it('has no colour for someone who has left', () => {
    const { container } = render(<PlayerAvatar name="Max" />);
    expect(container.firstElementChild?.className).toBe('player-avatar');
  });

  it('is hidden from screen readers, which read the name beside it', () => {
    const { container } = render(<PlayerAvatar name="Max" colour={0} />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });
});
