import './PlayerAvatar.css';

interface PlayerAvatarProps {
  /** The player's name; the avatar shows its first letter. */
  name: string;
  /** The player's colour number from the server, if they're still here. */
  colour?: number;
  /** Whether this is the viewer, who is always shown in LANcade cyan. */
  isYou?: boolean;
}

/**
 * A player's initial in a circle of their colour. Someone who has left has no
 * colour and is shown in grey.
 * @param props The player's name and colour, and whether it's the viewer.
 * @returns Avatar element.
 */
export function PlayerAvatar({ name, colour, isYou = false }: PlayerAvatarProps) {
  const tone = isYou ? 'you' : colour;
  return (
    <span className={`player-avatar${tone === undefined ? '' : ` player-avatar-${tone}`}`} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
