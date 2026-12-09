import { createContext, useContext } from 'react';

const NO_COLOURS: Record<string, number> = {};

/** Each player's colour number for the party, by player ID. The app provides it from the server state. */
export const PlayerColoursContext = createContext<Record<string, number>>(NO_COLOURS);

/**
 * Everyone's colour for the party, so any screen can show a player in theirs.
 * @returns Each player's colour number, by ID; someone who has left has none.
 */
export function usePlayerColours(): Record<string, number> {
  return useContext(PlayerColoursContext);
}
