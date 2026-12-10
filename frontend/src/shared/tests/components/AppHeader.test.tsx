import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AppHeader } from '../../components/AppHeader';

describe('AppHeader', () => {
  it("marks a game's header so its name stays clear of the Rules pill", () => {
    const { container } = render(<AppHeader kind="playing" gameName="Category Clash: Quick Fire" category="Animals" />);
    expect(container.querySelector('header')).toHaveClass('app-header-playing');
    expect(screen.getByRole('heading', { name: 'Animals' })).toBeInTheDocument();
  });

  it('leaves other headers unmarked', () => {
    const { container } = render(<AppHeader kind="party" />);
    expect(container.querySelector('header')).not.toHaveClass('app-header-playing');
  });
});
