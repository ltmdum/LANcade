import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EjectedBanner } from '../../components/EjectedBanner';

describe('EjectedBanner', () => {
  it('tells an ejected player what happened, in red, and that they can join again', () => {
    render(<EjectedBanner />);

    expect(screen.getByRole('status')).toHaveTextContent('The Game Master ejected you from the game. You can join again.');
    expect(screen.getByRole('status')).toHaveClass('notice-danger');
  });
});
