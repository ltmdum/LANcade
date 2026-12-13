import type { GameCatalogueEntry } from '@lancade/shared';
import { Sheet } from './Sheet';
import { FullGuideLink, GameExplainer } from './GameExplainer';

interface HowToPlaySheetProps {
  game: GameCatalogueEntry;
  onClose: () => void;
}

/**
 * How to play a game, in a sheet: the game explained, a link to the full guide, and Close.
 * @param props The game, and how to close.
 * @returns How to play sheet.
 */
export function HowToPlaySheet({ game, onClose }: HowToPlaySheetProps) {
  return (
    <Sheet label={`How to play ${game.shortName}`} onClose={onClose}>
      <GameExplainer game={game} />
      <FullGuideLink gameId={game.id} />
      <button type="button" className="how-to-play-close" onClick={onClose}>Close</button>
    </Sheet>
  );
}
