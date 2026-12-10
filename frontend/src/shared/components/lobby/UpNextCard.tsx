import { useState } from 'react';
import type { GameCatalogueEntry } from '@lancade/shared';
import { GameHeading } from './GameHeading';
import { LineIcon } from './LineIcon';
import { Sheet } from '../Sheet';

interface UpNextCardProps {
  /** What the card is headed, e.g. "Next game" or "Being played now". */
  label: string;
  /** The game's catalogue entry, once it has arrived. */
  entry?: GameCatalogueEntry;
  /** The game's full name, used until the catalogue arrives. */
  name: string;
  /** One line summing up the game's options, or "" when it has none. */
  summary: string;
  /** A game's several categories, which open in a sheet; empty for other games. */
  categories?: string[];
  /** Opens how to play the game; left out until the catalogue arrives. */
  onHowToPlay?: () => void;
}

/**
 * Every category in a sheet, one per line.
 * @param props The categories, and how to close the sheet.
 * @returns Sheet element.
 */
function CategoriesSheet({ categories, onClose }: { categories: string[]; onClose: () => void }) {
  return (
    <Sheet label="Categories" onClose={onClose}>
      <h2 className="lobby-sheet-title">Categories</h2>
      <ul className="lobby-card lobby-rows up-next-categories">
        {categories.map((category) => <li key={category}>{category}</li>)}
      </ul>
      <button type="button" className="lobby-primary" onClick={onClose}>Close</button>
    </Sheet>
  );
}

/**
 * The game players are about to play, or that's being played: its icon, name and tagline,
 * a summary of its options (with "6 categories ›" for a game with several), and How to play.
 * @param props The heading, the game, its options, and what How to play does.
 * @returns Game card element.
 */
export function UpNextCard({ label, entry, name, summary, categories = [], onHowToPlay }: UpNextCardProps) {
  const [showCategories, setShowCategories] = useState(false);
  return (
    <section className="lobby-section" aria-label={label}>
      <h2 className="lobby-label">{label}</h2>
      <div className="lobby-card">
        <GameHeading entry={entry} name={name} withTagline />
        {(summary || categories.length > 0 || onHowToPlay) && (
          <div className="lobby-game-options">
            <span className="lobby-sub name-cut">
              {categories.length > 0 && (
                <button type="button" className="lobby-link" onClick={() => setShowCategories(true)}>
                  {`${categories.length} ${categories.length === 1 ? 'category' : 'categories'} ›`}
                </button>
              )}
              {categories.length > 0 && summary && ' · '}
              {summary}
            </span>
            {onHowToPlay && (
              <button type="button" className="lobby-link lobby-how-to-play" onClick={onHowToPlay}>
                <LineIcon name="play" />How to play
              </button>
            )}
          </div>
        )}
      </div>
      {showCategories && <CategoriesSheet categories={categories} onClose={() => setShowCategories(false)} />}
    </section>
  );
}
