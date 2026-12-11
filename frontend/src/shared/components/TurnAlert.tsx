import type { ReactNode } from 'react';
import './TurnAlert.css';

/**
 * A small pill that bursts as it appears, to tell a player something is about them, such as
 * "Your turn!". Remount it (with a new key) to burst again.
 * @param props What it says, and whether it's a warning (red) rather than news (blue).
 * @returns Alert element.
 */
export function TurnAlert({ children, warning = false }: { children: ReactNode; warning?: boolean }) {
  return <p className={`turn-alert attention-burst${warning ? ' turn-alert-warning' : ''}`}>{children}</p>;
}
