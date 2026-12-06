import { useEffect, useRef, useState } from 'react';
import type { LifecycleStage } from '@lancade/shared';
import { START_COUNTDOWN_OVERLAY_MS } from '../components/StartCountdown';

/**
 * Play the pre-round countdown locally when a game moves from Between rounds
 * to Playing. For games whose later rounds start without the Game Master Start
 * button, and so without the server's own countdown.
 * @param stage Current lifecycle stage.
 * @param enabled Whether the current game opts in.
 * @returns A key for the countdown to show, or null when none is showing.
 */
export function useBetweenRoundsCountdown(stage: LifecycleStage, enabled: boolean): number | null {
  const previousStage = useRef(stage);
  const [countdownKey, setCountdownKey] = useState<number | null>(null);

  useEffect(() => {
    if (enabled && previousStage.current === 'between-rounds' && stage === 'playing') {
      setCountdownKey(Date.now());
    }
    previousStage.current = stage;
  }, [stage, enabled]);

  useEffect(() => {
    if (countdownKey === null) return;
    const timer = window.setTimeout(() => setCountdownKey(null), START_COUNTDOWN_OVERLAY_MS);
    return () => window.clearTimeout(timer);
  }, [countdownKey]);

  return countdownKey;
}
