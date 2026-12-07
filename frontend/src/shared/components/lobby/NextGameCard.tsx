import type { GameCatalogueEntry } from '@lancade/shared';
import { GameIcon } from '../GameIcon';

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
  const family = entry?.family;
  return (
    <section className="lobby-section" aria-label="Next game">
      <h2 className="lobby-label">Next game</h2>
      <div className="lobby-card">
        <div className="lobby-game">
          <GameIcon svg={entry?.icon} />
          <div className="lobby-game-names">
            {family && <span className="lobby-family">{family}</span>}
            <span className="lobby-game-name">{entry?.shortName ?? name}</span>
          </div>
          <button type="button" className="lobby-link" onClick={onChange}>Change</button>
        </div>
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
