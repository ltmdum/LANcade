import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EjectionBanner } from '../../components/EjectionBanner';

describe('EjectionBanner', () => {
  it('says who was ejected', () => {
    render(<EjectionBanner notice={{ name: 'Dave', ended: null }} />);

    expect(screen.getByRole('status')).toHaveTextContent('Dave was ejected.');
  });

  it('says when ejecting them ended the round', () => {
    render(<EjectionBanner notice={{ name: 'Dave', ended: 'round' }} />);

    expect(screen.getByRole('status')).toHaveTextContent('Dave was ejected, so the round ended.');
  });

  it('says when there were too few players left to carry on', () => {
    render(<EjectionBanner notice={{ name: 'Dave', ended: 'game' }} />);

    expect(screen.getByRole('status')).toHaveTextContent('Dave was ejected, so the game ended. Not enough players.');
  });
});
