import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { GameIcon } from '../../components/GameIcon';

describe('GameIcon', () => {
  it("draws the game's line icon on a tile", () => {
    const { container } = render(<GameIcon svg='<svg viewBox="0 0 24 24"><path d="M1 1"/></svg>' />);
    expect(container.querySelector('.game-icon svg path')).not.toBeNull();
  });

  it('shows an empty tile until the icon arrives', () => {
    const { container } = render(<GameIcon size="small" />);
    expect(container.firstElementChild).toHaveClass('game-icon', 'game-icon-small');
    expect(container.firstElementChild).toBeEmptyDOMElement();
  });
});
