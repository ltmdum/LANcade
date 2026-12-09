import { useEffect, useState, type ReactNode } from 'react';
import type { GameCatalogueEntry } from '@lancade/shared';
import { Sheet } from './Sheet';
import { GameIcon } from './GameIcon';
import { fullGuideUrl } from '../utils/fullGuide';
import './HowToPlaySheet.css';

interface HowToPlaySheetProps {
  game: GameCatalogueEntry;
  onClose: () => void;
  /** Shown instead of Close, such as the game picker's Play button. */
  action?: ReactNode;
}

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
 * How to play a game, the same everywhere a game is explained: its video beside three short
 * lines, and a link to the full guide.
 * @param props The game, how to close, and what to show instead of Close.
 * @returns How to play sheet.
 */
export function HowToPlaySheet({ game, onClose, action }: HowToPlaySheetProps) {
  const [watching, setWatching] = useState(false);
  return (
    <>
      <Sheet label={`How to play ${game.shortName}`} onClose={onClose}>
        <div className="how-to-play-head">
          <GameIcon svg={game.icon} />
          <div className="how-to-play-names">
            {game.family && <span className="how-to-play-family">{game.family}</span>}
            <span className="how-to-play-name">{game.shortName}</span>
            <span className="how-to-play-who">{whoFor(game)}</span>
          </div>
        </div>
        <div className="how-to-play-body">
          <VideoTile game={game} onPlay={() => setWatching(true)} />
          <ul className="how-to-play-lines">
            {game.howToPlay.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
        <a className="how-to-play-guide" href={fullGuideUrl(game.id)} target="_blank" rel="noopener noreferrer">Full guide ›</a>
        {action ?? <button type="button" className="how-to-play-close" onClick={onClose}>Close</button>}
      </Sheet>
      {watching && game.videoUrl && <FullVideo name={game.shortName} url={game.videoUrl} onClose={() => setWatching(false)} />}
    </>
  );
}

/**
 * The game's video as a portrait thumbnail to tap. Without a video, or when it can't load (no
 * internet), the space shows the game's icon instead.
 * @param props The game, and what tapping the thumbnail does.
 * @returns Video tile element.
 */
function VideoTile({ game, onPlay }: { game: GameCatalogueEntry; onPlay: () => void }) {
  const [failed, setFailed] = useState(false);
  if (!game.videoUrl || failed) {
    return <span className="how-to-play-video how-to-play-video-icon" data-testid="video-icon"><GameIcon svg={game.icon} /></span>;
  }
  return (
    <button type="button" className="how-to-play-video" onClick={onPlay} aria-label={`Watch ${game.shortName} being played`}>
      <video src={`${game.videoUrl}#t=0.5`} muted playsInline preload="metadata" onError={() => setFailed(true)} />
      <span className="how-to-play-video-play" aria-hidden="true">▶</span>
    </button>
  );
}

/**
 * The game's video, almost full screen, over everything else.
 * @param props The game's name, the video's address, and how to close it.
 * @returns Full screen video element.
 */
function FullVideo({ name, url, onClose }: { name: string; url: string; onClose: () => void }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    // Escape closes the video only, not the sheet under it.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return (
    <div className="how-to-play-full" role="dialog" aria-modal="true" aria-label={`${name} video`}>
      <div className="how-to-play-full-bar">
        <span>How to play {name}</span>
        <button type="button" className="how-to-play-full-close" onClick={onClose} aria-label="Close the video">✕</button>
      </div>
      {failed
        ? <p className="how-to-play-full-problem">The video needs an internet connection.</p>
        : <video className="how-to-play-full-video" src={url} autoPlay playsInline controls onError={() => setFailed(true)} />}
    </div>
  );
}
