import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { GameCatalogueEntry } from '@lancade/shared';
import { GameIcon } from './GameIcon';
import { FullVideo } from './FullVideo';
import { PlayIcon } from './PlayIcon';
import { fullGuideUrl } from '../utils/fullGuide';
import { useCaptivePortal } from '../hooks/useCaptivePortal';
import './GameExplainer.css';

/**
 * Who a game is for, in a few words.
 * @param game The game.
 * @returns e.g. "2+ players · Medals", or "2–8 players" for a game with a limit.
 */
export function whoFor(game: GameCatalogueEntry): string {
  const players = game.maxPlayers ? `${game.minPlayers}–${game.maxPlayers}` : `${game.minPlayers}+`;
  return `${players} players${game.medals ? ' · Medals' : ''}`;
}

/**
 * The link to a game's full guide: on the website in a new tab, or in captive-portal mode the
 * server's own copy in the same window, since the sign-in window can't open another.
 * @param props The game's ID.
 * @returns Link element.
 */
export function FullGuideLink({ gameId }: { gameId: string }) {
  const local = useCaptivePortal();
  const newTab = local ? {} : { target: '_blank', rel: 'noopener noreferrer' };
  return <a className="how-to-play-guide" href={fullGuideUrl(gameId, local)} {...newTab}>Full guide ›</a>;
}

interface GameExplainerProps {
  game: GameCatalogueEntry;
  /** Who the game is for, when it should say more than whoFor does, such as that it needs more players. */
  who?: string;
  /** Shown between the name and the video, such as the game's options. */
  belowHead?: ReactNode;
  /** Shown under the three lines, beside the video, such as a link to the full guide. */
  belowLines?: ReactNode;
}

/**
 * A game explained: its icon and name, its video beside three short lines, and the video
 * almost full screen, with sound, when it's tapped. The full video goes on the page itself, so
 * nothing the explainer sits in (a sliding sheet, a card) can hold it back.
 * @param props The game, who it's for, and anything to show under its name or lines.
 * @returns The game's head and body.
 */
export function GameExplainer({ game, who, belowHead, belowLines }: GameExplainerProps) {
  const [watching, setWatching] = useState(false);
  return (
    <>
      <div className="how-to-play-head">
        <GameIcon svg={game.icon} />
        <div className="how-to-play-names">
          {game.family && <span className="how-to-play-family">{game.family}</span>}
          <span className="how-to-play-name">{game.shortName}</span>
          <span className="how-to-play-who">{who ?? whoFor(game)}</span>
        </div>
      </div>
      {belowHead}
      <div className="how-to-play-body">
        <VideoTile game={game} onPlay={() => setWatching(true)} />
        <div className="how-to-play-text">
          <ul className="how-to-play-lines">
            {game.howToPlay.map((line) => <li key={line}>{line}</li>)}
          </ul>
          {belowLines}
        </div>
      </div>
      {watching && game.videoUrl && createPortal(<FullVideo name={game.shortName} url={game.videoUrl} onClose={() => setWatching(false)} />, document.body)}
    </>
  );
}

/**
 * The game's video as a portrait tile to tap: a still from it, with a play button. Nothing of the
 * video itself loads until it's tapped. Without a video, or when the still can't load (no
 * internet), the space shows the game's icon instead.
 * @param props The game, and what tapping the tile does.
 * @returns Video tile element.
 */
function VideoTile({ game, onPlay }: { game: GameCatalogueEntry; onPlay: () => void }) {
  const [failed, setFailed] = useState(false);
  if (!game.videoUrl || failed) {
    return <span className="how-to-play-video how-to-play-video-icon" data-testid="video-icon"><GameIcon svg={game.icon} /></span>;
  }
  return (
    <button type="button" className="how-to-play-video" onClick={onPlay} aria-label={`Watch ${game.shortName} being played`}>
      {game.posterUrl && <img src={game.posterUrl} alt="" loading="lazy" onError={() => setFailed(true)} />}
      <span className="how-to-play-video-play" aria-hidden="true"><PlayIcon /></span>
    </button>
  );
}
