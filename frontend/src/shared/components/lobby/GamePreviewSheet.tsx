import type { GameCatalogueEntry } from '@lancade/shared';
import { HowToPlaySheet } from '../HowToPlaySheet';

interface GamePreviewSheetProps {
  game: GameCatalogueEntry;
  playerCount: number;
  /** Whether this is the game already chosen for next. */
  chosen: boolean;
  onChoose: () => void;
  onClose: () => void;
}

/**
 * A game's preview in the picker: how to play it, with Switch to (or Keep, for the game already
 * chosen) instead of Close. Choosing doesn't start it: Start in the lobby does. A game can be
 * chosen before enough players are here; Start waits for them.
 * @param props The game, how many are here, whether it's already chosen, and what choosing and closing do.
 * @returns Preview sheet element.
 */
export function GamePreviewSheet({ game, playerCount, chosen, onChoose, onClose }: GamePreviewSheetProps) {
  const short = playerCount < game.minPlayers;
  return (
    <HowToPlaySheet game={game} onClose={onClose} action={
      <>
        <button type="button" className="lobby-primary" onClick={onChoose}>{`${chosen ? 'Keep' : 'Switch to'} ${game.shortName}`}</button>
        {short && <p className="lobby-hint">{`Needs ${game.minPlayers}+ players to start`}</p>}
      </>
    } />
  );
}
