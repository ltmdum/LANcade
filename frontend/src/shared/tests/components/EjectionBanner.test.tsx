import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EjectionBanner } from '../../components/EjectionBanner';

describe('EjectionBanner', () => {
  it('says who was ejected', () => {
    render(<EjectionBanner notice={{ name: 'Dave', roundEnded: false }} />);

    expect(screen.getByRole('status')).toHaveTextContent('Dave was ejected.');
  });

  it('says when ejecting them ended the round', () => {
    render(<EjectionBanner notice={{ name: 'Dave', roundEnded: true }} />);

    expect(screen.getByRole('status')).toHaveTextContent('Dave was ejected, so the round ended.');
  });
});
