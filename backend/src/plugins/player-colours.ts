/** How many player colours there are. */
export const PLAYER_COLOUR_COUNT = 8;

/**
 * Gives each player a colour (0 to 7) to show them in, kept for as long as
 * they stay. A newcomer gets the first colour nobody here has; once all are
 * taken, the colour fewest people have. Someone who leaves frees their colour.
 */
export interface PlayerColours {
  /**
   * Update who is here and say everyone's colour.
   * @param playerIds Everyone here, current and waiting players, in the order they joined.
   * @returns Each player's colour, by ID.
   */
  update(playerIds: string[]): Record<string, number>;
  /** Forget every colour, as when the session resets. */
  clear(): void;
}

/**
 * Create the player colours for a server session.
 * @returns Player colours.
 */
export function createPlayerColours(): PlayerColours {
  let colours = new Map<string, number>();

  /**
   * The colour for a newcomer: the first nobody has, or else the one fewest have.
   * @param taken Colours already given out.
   * @returns Colour index.
   */
  function nextColour(taken: number[]): number {
    const counts = Array.from({ length: PLAYER_COLOUR_COUNT }, (_, colour) => taken.filter((t) => t === colour).length);
    return counts.indexOf(Math.min(...counts));
  }

  function update(playerIds: string[]): Record<string, number> {
    const kept = new Map(playerIds.filter((id) => colours.has(id)).map((id) => [id, colours.get(id)!] as const));
    for (const id of playerIds) {
      if (!kept.has(id)) kept.set(id, nextColour([...kept.values()]));
    }
    colours = kept;
    return Object.fromEntries(colours);
  }

  function clear(): void {
    colours = new Map();
  }

  return { update, clear };
}
