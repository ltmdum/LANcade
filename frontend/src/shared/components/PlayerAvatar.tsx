import { usePlayerColours } from '../hooks/usePlayerColours';
import './PlayerAvatar.css';

interface PlayerAvatarProps {
  /** The player's name; the avatar shows its first letter. */
  name: string;
  /** The player's colour number from the server, if they're still here. */
  colour?: number;
  /** The player's ID, to look their colour up from the party's colours when `colour` isn't given. */
  playerId?: string;
}

/**
 * A player's initial in a circle of their colour. Someone who has left has no
 * colour and is shown in grey.
 * @param props The player's name, and their colour or ID.
 * @returns Avatar element.
 */
export function PlayerAvatar({ name, colour: given, playerId }: PlayerAvatarProps) {
  const colours = usePlayerColours();
  const colour = given ?? (playerId === undefined ? undefined : colours[playerId]);
  return (
    <span className={`player-avatar${colour === undefined ? '' : ` player-avatar-${colour}`}`} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
