import { useEffect, useRef, useState } from 'react';
import { formatRoundTime } from '../hooks/useRoundTimer';
import { PlayIcon } from './PlayIcon';
import './FullVideo.css';

/** Where the video is: waiting for enough to play, playing, or stopped. */
type Playback = 'loading' | 'playing' | 'paused';

/** What a tap on the video does, for each state. */
const TAP_LABELS: Record<Playback, string> = { loading: 'Loading the video', playing: 'Pause', paused: 'Play' };

/** How far through the video is, and how long it runs, in seconds. */
interface VideoTime {
  at: number;
  length: number;
}

/**
 * A game's video, almost full screen, over everything else.
 * @param props The game's name, the video's address, and how to close it.
 * @returns Full screen video element.
 */
export function FullVideo({ name, url, onClose }: { name: string; url: string; onClose: () => void }) {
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
        : <Player url={url} onError={() => setFailed(true)} />}
    </div>
  );
}

/**
 * The video, which starts by itself once enough has loaded, pauses or plays again with a tap
 * anywhere on it, and has a seek bar beneath it. If the phone won't start it, a play button shows instead.
 * @param props The video's address, and what to do when it can't play.
 * @returns The video and its seek bar.
 */
function Player({ url, onError }: { url: string; onError: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playback, setPlayback] = useState<Playback>('loading');
  const [time, setTime] = useState<VideoTime>({ at: 0, length: 0 });
  const video = () => videoRef.current!;
  const start = () => video().play().catch(() => setPlayback('paused'));
  const tell = () => setTime({ at: video().currentTime, length: video().duration });
  const seek = (at: number) => {
    video().currentTime = at;
    setTime((now) => ({ ...now, at }));
  };
  return (
    <>
      <button
        type="button"
        className="how-to-play-full-stage"
        aria-label={TAP_LABELS[playback]}
        onClick={() => (video().paused ? void start() : video().pause())}
      >
        <video
          ref={videoRef}
          className="how-to-play-full-video"
          src={url}
          playsInline
          onCanPlay={() => playback === 'loading' && void start()}
          onLoadedMetadata={tell}
          onTimeUpdate={tell}
          onPlaying={() => setPlayback('playing')}
          onWaiting={() => setPlayback('loading')}
          onPause={() => setPlayback('paused')}
          onEnded={() => setPlayback('paused')}
          onError={onError}
        />
        {playback === 'loading' && <span className="how-to-play-full-spinner" aria-hidden="true" />}
        {playback === 'paused' && <span className="how-to-play-full-paused" aria-hidden="true"><PlayIcon /></span>}
      </button>
      {time.length > 0 && <SeekBar time={time} onSeek={seek} />}
    </>
  );
}

/**
 * A bar to drag back or forward through the video, between the time so far and its length.
 * @param props How far through the video is, and what to do when the bar is dragged.
 * @returns Seek bar element.
 */
function SeekBar({ time, onSeek }: { time: VideoTime; onSeek: (at: number) => void }) {
  return (
    <div className="how-to-play-full-seek">
      <span>{clock(time.at)}</span>
      <input
        type="range"
        min={0}
        max={time.length}
        step={0.1}
        value={time.at}
        aria-label="Position in the video"
        onChange={(event) => onSeek(Number(event.target.value))}
      />
      <span>{clock(time.length)}</span>
    </div>
  );
}

/**
 * A point in the video as minutes and seconds, e.g. "1:25".
 * @param seconds Seconds from the start.
 * @returns The time as m:ss.
 */
function clock(seconds: number): string {
  const whole = Math.round(seconds);
  return formatRoundTime(Math.floor(whole / 60), whole % 60);
}
