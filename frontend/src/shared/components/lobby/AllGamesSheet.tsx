import type { GameCatalogueEntry } from '@lancade/shared';
import { Sheet } from '../Sheet';
import { GameIcon } from '../GameIcon';
import { playersLine } from './playersLine';
import './GameCarousel.css';

interface AllGamesSheetProps {
  games: GameCatalogueEntry[];
  /** The index of the game the carousel shows. */
  shown: number;
  playerCount: number;
  /** Jump to a game. */
  onPick: (index: number) => void;
  onClose: () => void;
}

/**
 * Every game at once, to jump to one without swiping past the rest.
 * @param props The games, the one shown, how many are here, and what picking and closing do.
 * @returns Sheet element.
 */
export function AllGamesSheet({ games, shown, playerCount, onPick, onClose }: AllGamesSheetProps) {
  return (
    <Sheet label="All games" onClose={onClose}>
      <div className="lobby-row">
        <h2 className="game-carousel-title">All games</h2>
        <button type="button" className="lobby-link" onClick={onClose}>Close</button>
      </div>
      <div className="game-carousel-list">
        {games.map((game, index) => (
          <button type="button" key={game.id} className="game-carousel-tile" aria-current={index === shown || undefined} onClick={() => onPick(index)}>
            <GameIcon svg={game.icon} size="small" />
            <span className="game-carousel-tile-names">
              <b className="name-cut">{game.shortName}</b>
              <span className="lobby-sub">{playersLine(game, playerCount)}</span>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
