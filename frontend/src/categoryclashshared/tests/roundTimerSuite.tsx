import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { CategoryClashState } from '@lancade/shared';

/** Options for the shared round timer test suite. */
interface RoundTimerSuiteOptions {
  /** Build a state with an active round the game can render. */
  createActiveState: () => CategoryClashState;
  /** Render the game component under test for the given state. */
  renderGame: (state: CategoryClashState) => ReactElement;
}

const NOW = new Date('2026-01-01T00:00:00Z').getTime();

/**
 * Shared tests for timed category-clash rounds: the client countdown must
 * follow the server's round deadline (adjusted for clock skew) rather than
 * restarting the full duration whenever the client first sees the round.
 * @param options Game-specific state factory and renderer.
 */
export function describeRoundTimer({ createActiveState, renderGame }: RoundTimerSuiteOptions): void {
  describe('round timer', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(NOW);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('counts down to the server round end when joining mid-round', () => {
      const state = createActiveState();
      state.serverTime = NOW;
      state.round.durationMs = 60000;
      state.round.endsAt = NOW + 20000;

      render(renderGame(state));

      expect(screen.getByText('00:20')).toBeInTheDocument();
    });

    it('corrects the countdown for client clock skew', () => {
      // The client clock runs 5 seconds ahead of the server clock.
      const serverNow = NOW - 5000;
      const state = createActiveState();
      state.serverTime = serverNow;
      state.round.durationMs = 60000;
      state.round.endsAt = serverNow + 30000;

      render(renderGame(state));

      expect(screen.getByText('00:30')).toBeInTheDocument();
    });

    it('reports time up when the server deadline has already passed', () => {
      const state = createActiveState();
      state.serverTime = NOW;
      state.round.durationMs = 60000;
      state.round.endsAt = NOW - 1000;

      render(renderGame(state));
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(screen.getByText(/^Time is up\./)).toBeInTheDocument();
      expect(fetch).toHaveBeenCalledWith('/api/round/finish', expect.anything());
    });
  });
}
