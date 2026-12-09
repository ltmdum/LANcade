import type { ReactNode } from 'react';
import type { GameCatalogueEntry } from '@lancade/shared';
import { GameIcon } from '../GameIcon';

interface GameHeadingProps {
  /** The game's catalogue entry, once it has arrived. */
  entry?: GameCatalogueEntry;
  /** The game's full name, used until the catalogue arrives. */
  name: string;
  /** Whether to add the game's one-line tagline under its name. */
  withTagline?: boolean;
  /** Anything to put at the end of the row, such as Change. */
  children?: ReactNode;
}

/**
 * A game's icon, family and name in a row, as the lobby's game cards show it.
 * @param props The game, whether to add its tagline, and anything for the end of the row.
 * @returns Heading row element.
 */
export function GameHeading({ entry, name, withTagline = false, children }: GameHeadingProps) {
  const family = entry?.family;
  return (
    <div className="lobby-game">
      <GameIcon svg={entry?.icon} />
      <div className="lobby-game-names">
        {family && <span className="lobby-family">{family}</span>}
        <span className="lobby-game-name">{entry?.shortName ?? name}</span>
        {withTagline && entry && <span className="lobby-sub">{entry.tagline}</span>}
      </div>
      {children}
    </div>
  );
}
