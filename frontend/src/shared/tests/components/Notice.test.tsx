import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Notice } from '../../components/Notice';

describe('Notice', () => {
  it('shows its message, neutral by default', () => {
    render(<Notice>Dave was ejected.</Notice>);

    const notice = screen.getByRole('status');
    expect(notice).toHaveTextContent('Dave was ejected.');
    expect(notice).toHaveClass('notice', 'notice-neutral');
  });

  it('takes a tone', () => {
    render(<Notice tone="warning">Careful</Notice>);

    expect(screen.getByRole('status')).toHaveClass('notice-warning');
  });

  it('fades out when asked, and not otherwise', () => {
    const { rerender } = render(<Notice tone="accent">Stays</Notice>);
    expect(screen.getByRole('status')).not.toHaveClass('notice-fading');

    rerender(<Notice tone="accent" fading>Goes</Notice>);
    expect(screen.getByRole('status')).toHaveClass('notice-fading');
  });

});
