import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EjectedBanner } from '../../components/EjectedBanner';

describe('EjectedBanner', () => {
  it('tells an ejected player what happened', () => {
    render(<EjectedBanner />);

    expect(screen.getByRole('status')).toHaveTextContent('The admin ejected you from the game.');
  });
});
