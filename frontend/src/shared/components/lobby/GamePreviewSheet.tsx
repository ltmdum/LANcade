import type { GameCatalogueEntry } from '@lancade/shared';
import { HowToPlaySheet } from '../HowToPlaySheet';

interface GamePreviewSheetProps {
  game: GameCatalogueEntry;
  playerCount: number;
  onPlay: () => void;
  onClose: () => void;
}

/**
 * A game's preview in the picker: how to play it, with Play instead of Close.
 * @param props The game, how many are here, and what Play and closing do.
 * @returns Preview sheet element.
 */
export function GamePreviewSheet({ game, playerCount, onPlay, onClose }: GamePreviewSheetProps) {
  const short = playerCount < game.minPlayers;
  return (
    <HowToPlaySheet game={game} onClose={onClose} action={
      <button type="button" className="lobby-primary" onClick={onPlay} disabled={short}>
        {short ? `Needs ${game.minPlayers}+ players` : `Play ${game.shortName}`}
      </button>
    } />
  );
}
