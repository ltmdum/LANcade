import type { GameCatalogueEntry } from '@lancade/shared';
import { GameHeading } from './GameHeading';

interface NextGameCardProps {
  /** The game's catalogue entry, once it has arrived. */
  entry?: GameCatalogueEntry;
  /** The game's full name, used until the catalogue arrives. */
  name: string;
  /** One line summing up the game's options, or "" when it has none. */
  summary: string;
  onChange: () => void;
  onOptions: () => void;
}

/**
 * The game that starts next: its icon and name, Change, and a summary of its options.
 * @param props The game, its options summary, and what Change and Options do.
 * @returns Next game card element.
 */
export function NextGameCard({ entry, name, summary, onChange, onOptions }: NextGameCardProps) {
  return (
    <section className="lobby-section" aria-label="Next game">
      <h2 className="lobby-label">Next game</h2>
      <div className="lobby-card">
        <GameHeading entry={entry} name={name}>
          <button type="button" className="lobby-link" onClick={onChange}>Change</button>
        </GameHeading>
        {summary && (
          <div className="lobby-game-options">
            <span className="lobby-sub name-cut">{summary}</span>
            <button type="button" className="lobby-link" onClick={onOptions}>Options</button>
          </div>
        )}
      </div>
    </section>
  );
}
