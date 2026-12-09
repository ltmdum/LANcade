import type { GameCatalogueEntry } from '@lancade/shared';
import { GameHeading } from './GameHeading';
import { LineIcon } from './LineIcon';

interface UpNextCardProps {
  /** What the card is headed, e.g. "Next game" or "Being played now". */
  label: string;
  /** The game's catalogue entry, once it has arrived. */
  entry?: GameCatalogueEntry;
  /** The game's full name, used until the catalogue arrives. */
  name: string;
  /** One line summing up the game's options, or "" when it has none. */
  summary: string;
  /** Opens how to play the game; left out until the catalogue arrives. */
  onHowToPlay?: () => void;
}

/**
 * The game players are about to play, or that's being played: its icon, name and tagline,
 * a summary of its options, and How to play.
 * @param props The heading, the game, its options summary, and what How to play does.
 * @returns Game card element.
 */
export function UpNextCard({ label, entry, name, summary, onHowToPlay }: UpNextCardProps) {
  return (
    <section className="lobby-section" aria-label={label}>
      <h2 className="lobby-label">{label}</h2>
      <div className="lobby-card">
        <GameHeading entry={entry} name={name} withTagline />
        {(summary || onHowToPlay) && (
          <div className="lobby-game-options">
            <span className="lobby-sub name-cut">{summary}</span>
            {onHowToPlay && (
              <button type="button" className="lobby-link lobby-how-to-play" onClick={onHowToPlay}>
                <LineIcon name="play" />How to play
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
