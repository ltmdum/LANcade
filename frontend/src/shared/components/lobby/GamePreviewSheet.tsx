import type { GameCatalogueEntry } from '@lancade/shared';
import { Sheet } from '../Sheet';
import { GameIcon } from '../GameIcon';

interface GamePreviewSheetProps {
  game: GameCatalogueEntry;
  playerCount: number;
  onPlay: () => void;
  onClose: () => void;
}

/**
 * A game's preview: what it is, how to play in three lines, and Play.
 * @param props The game, how many are here, and what Play and closing do.
 * @returns Preview sheet element.
 */
export function GamePreviewSheet({ game, playerCount, onPlay, onClose }: GamePreviewSheetProps) {
  const short = playerCount < game.minPlayers;
  return (
    <Sheet label={game.shortName} onClose={onClose}>
      <div className="lobby-game">
        <GameIcon svg={game.icon} />
        <div className="lobby-game-names">
          {game.family && <span className="lobby-family">{game.family}</span>}
          <span className="lobby-game-name">{game.shortName}</span>
        </div>
      </div>
      <ul className="lobby-how-to-play">
        {game.howToPlay.map((line) => <li key={line}>{line}</li>)}
      </ul>
      <div className="lobby-pills">
        <span className="lobby-pill">{game.minPlayers}+ players</span>
        {game.medals && <span className="lobby-pill">Medals</span>}
      </div>
      <button type="button" className="lobby-primary" onClick={onPlay} disabled={short}>
        {short ? `Needs ${game.minPlayers}+ players` : `Play ${game.shortName}`}
      </button>
    </Sheet>
  );
}
