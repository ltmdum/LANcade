import type { GameInfo } from '@lancade/shared';
import { Sheet } from '../Sheet';
import { GameSelector } from '../GameSelector';

interface GameChangeSheetProps {
  games: GameInfo[];
  selectedGameId: string;
  accessKey: string;
  onUnauthorized: () => void;
  onClose: () => void;
}

/**
 * Choose the next game.
 * @param props The games, the one chosen, and how to close.
 * @returns Game change sheet element.
 */
export function GameChangeSheet({ games, selectedGameId, accessKey, onUnauthorized, onClose }: GameChangeSheetProps) {
  return (
    <Sheet label="Choose a game" onClose={onClose}>
      <GameSelector games={games} selectedGameId={selectedGameId} accessKey={accessKey} onUnauthorized={onUnauthorized} />
      <button type="button" className="lobby-primary" onClick={onClose}>Done</button>
    </Sheet>
  );
}
