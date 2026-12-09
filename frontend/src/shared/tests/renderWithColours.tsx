import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { PlayerColoursContext } from '../hooks/usePlayerColours';

/**
 * Render a screen as the app does, with everyone's party colours available.
 * @param ui The screen to render.
 * @param colours Each player's colour number, by ID.
 * @returns The render result.
 */
export function renderWithColours(ui: ReactElement, colours: Record<string, number>) {
  return render(<PlayerColoursContext.Provider value={colours}>{ui}</PlayerColoursContext.Provider>);
}

/**
 * The avatars on screen, as "initial:colour class" strings, in order.
 * @param container Where to look.
 * @returns e.g. ["S:player-avatar-2", "J:player-avatar"].
 */
export function avatarsIn(container: HTMLElement): string[] {
  return [...container.querySelectorAll('.player-avatar')].map(
    (a) => `${a.textContent}:${[...a.classList].filter((c) => c !== 'player-avatar').join(' ') || 'player-avatar'}`,
  );
}
