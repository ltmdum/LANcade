import { useEffect, useState } from 'react';
import type { GameCatalogueEntry } from '@lancade/shared';
import { GameIcon } from '../GameIcon';
import { GamePreviewSheet } from './GamePreviewSheet';

interface GamePickerProps {
  games: GameCatalogueEntry[];
  selectedGameId: string;
  /** How many players are here, to dim games that need more. */
  playerCount: number;
  onBack: () => void;
  /** Choose a game for next; resolves once the server has it. */
  onChoose: (gameId: string) => void;
}

/**
 * Who a game is for, in a few words.
 * @param game The game.
 * @param playerCount How many players are here.
 * @returns e.g. "2+ players · Medals", or "Needs 3+ players" when there aren't enough.
 */
export function playersLine(game: GameCatalogueEntry, playerCount: number): string {
  if (playerCount < game.minPlayers) return `Needs ${game.minPlayers}+ players`;
  return `${game.minPlayers}+ players${game.medals ? ' · Medals' : ''}`;
}

/**
 * One game's card in the grid.
 * @param props The game, whether it's chosen, how many are here, and what tapping does.
 * @returns Card element.
 */
function GameCard({ game, selected, playerCount, onTap }: { game: GameCatalogueEntry; selected: boolean; playerCount: number; onTap: () => void }) {
  const dim = playerCount < game.minPlayers;
  const className = `lobby-game-card${selected ? ' lobby-game-card-selected' : ''}${dim ? ' lobby-game-card-dim' : ''}`;
  return (
    <button type="button" className={className} onClick={onTap} aria-current={selected || undefined}>
      <GameIcon svg={game.icon} size="small" />
      <b>{game.shortName}</b>
      <span className="lobby-game-card-tagline">{game.tagline}</span>
      <span className="lobby-game-card-players">{playersLine(game, playerCount)}</span>
    </button>
  );
}

/**
 * Choose the next game from a grid of cards. Tapping a card opens its preview.
 * @param props The games, the one chosen, how many are here, and what Back and choosing do.
 * @returns Picker element.
 */
export function GamePicker({ games, selectedGameId, playerCount, onBack, onChoose }: GamePickerProps) {
  const [preview, setPreview] = useState<GameCatalogueEntry | null>(null);
  useEffect(() => { document.documentElement.scrollTop = 0; }, []);
  return (
    <div className="lobby">
      <div className="lobby-row">
        <button type="button" className="lobby-link" onClick={onBack}>‹ Back</button>
        <span className="lobby-sub">{playerCount} here</span>
      </div>
      <h1 className="lobby-title">Choose a game</h1>
      <div className="lobby-game-grid">
        {games.map((game) => (
          <GameCard key={game.id} game={game} selected={game.id === selectedGameId} playerCount={playerCount} onTap={() => setPreview(game)} />
        ))}
      </div>
      {preview && (
        <GamePreviewSheet game={preview} playerCount={playerCount} onClose={() => setPreview(null)}
          onPlay={() => { setPreview(null); onChoose(preview.id); }} />
      )}
    </div>
  );
}
