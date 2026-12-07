import './PlayerAvatar.css';

interface PlayerAvatarProps {
  /** The player's name; the avatar shows its first letter. */
  name: string;
  /** The player's colour number from the server, if they're still here. */
  colour?: number;
}

/**
 * A player's initial in a circle of their colour. Someone who has left has no
 * colour and is shown in grey.
 * @param props The player's name and colour.
 * @returns Avatar element.
 */
export function PlayerAvatar({ name, colour }: PlayerAvatarProps) {
  return (
    <span className={`player-avatar${colour === undefined ? '' : ` player-avatar-${colour}`}`} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
