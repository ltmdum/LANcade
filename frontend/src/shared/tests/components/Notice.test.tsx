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
});
