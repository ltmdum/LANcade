import './GameIcon.css';

interface GameIconProps {
  /** The game's line icon, as SVG markup from the game catalogue. */
  svg?: string;
  /** "small" for the All games list; standard size otherwise. */
  size?: 'small' | 'standard';
}

/**
 * A game's cyan line icon on a tinted tile. Shows an empty tile until the catalogue arrives.
 * @param props The icon markup and size.
 * @returns Icon tile element.
 */
export function GameIcon({ svg, size = 'standard' }: GameIconProps) {
  const className = size === 'small' ? 'game-icon game-icon-small' : 'game-icon';
  // The markup comes from our own server's game plugins, never from players.
  return <span className={className} aria-hidden="true" dangerouslySetInnerHTML={svg ? { __html: svg } : undefined} />;
}
