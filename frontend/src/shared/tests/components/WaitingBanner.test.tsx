import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WaitingBanner } from '../../components/WaitingBanner';

describe('WaitingBanner', () => {
  it('tells a waiting player when they will join', () => {
    render(<WaitingBanner />);

    expect(screen.getByRole('status')).toHaveTextContent("You'll join at the start of the next round.");
  });
});
