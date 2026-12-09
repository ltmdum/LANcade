import { createContext, useCallback, useContext } from 'react';
import './playerColours.css';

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

/**
 * A way to write a player's name in their party colour.
 * @returns For a player ID, the class that colours text in their colour, or "" for someone with none (who has left, or isn't a player).
 */
export function usePlayerTextClass(): (playerId: string) => string {
  const colours = usePlayerColours();
  return useCallback((playerId: string) => {
    const colour = colours[playerId];
    return colour === undefined ? '' : `player-text-${colour}`;
  }, [colours]);
}
