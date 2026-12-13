import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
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

  it('can be dismissed, when it says what dismissing does', () => {
    const onDismiss = vi.fn();
    const { rerender } = render(<Notice>Stays</Notice>);
    expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull();

    rerender(<Notice onDismiss={onDismiss}>Goes</Notice>);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalled();
  });
});
