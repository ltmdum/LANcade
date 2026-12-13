import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { InactivityTimer } from '../components/InactivityTimer';

afterEach(() => vi.useRealTimers());

describe('InactivityTimer', () => {
  it('counts down to the reveal, allowing for clock skew, and turns urgent for the last 5 seconds', () => {
    vi.useFakeTimers({ now: 100_000 });
    const { container, rerender } = render(<InactivityTimer roundEndsAt={108_000} clockSkewMs={1_000} />);
    expect(screen.getByText('9s')).toBeInTheDocument();
    expect(container.firstChild).not.toHaveClass('te-timer--urgent');
    act(() => { vi.advanceTimersByTime(4_000); });
    expect(screen.getByText('5s')).toBeInTheDocument();
    expect(container.firstChild).toHaveClass('te-timer--urgent');
    rerender(<InactivityTimer roundEndsAt={null} clockSkewMs={1_000} />);
    expect(container.firstChild).toBeNull();
  });
});
