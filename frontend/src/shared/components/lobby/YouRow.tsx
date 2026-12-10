import { useState, type FormEvent } from 'react';
import { MAX_PLAYER_NAME_LENGTH, type PlayerInfo } from '@lancade/shared';
import { PlayerAvatar } from '../PlayerAvatar';
import { LineIcon } from './LineIcon';
import { NameSheet } from './NameSheet';
import { submitPlayerName } from '../../utils/playerName';
import { NO_AUTOFILL } from '../../utils/noAutofill';

/** Whether the Game Master plays or only watches, and how to change it. */
export interface PlayingChoice {
  /** True when the Game Master plays, false when they only watch. */
  isPlaying: boolean;
  onChange: (playing: boolean) => void;
}

interface YouRowProps {
  /** This device's player, once they've joined. */
  you?: PlayerInfo;
  colour?: number;
  /** Playing / Watching, which only the Game Master has. */
  playing?: PlayingChoice;
  /** The name last used on this device, to suggest when joining. */
  suggestedName: string;
  accessKey: string;
  /** Called when the server accepts a name: on joining or renaming. */
  onNameSaved: (playerId: string, name: string) => void;
}

/**
 * Playing / Watching, as a two-part switch.
 * @param props Whether playing, and what to do on a change.
 * @returns Segmented control element.
 */
function PlayingSwitch({ isPlaying, onChange }: { isPlaying: boolean; onChange: (playing: boolean) => void }) {
  return (
    <div className="lobby-segments" role="group" aria-label="Playing or watching">
      <button type="button" aria-pressed={isPlaying} onClick={() => onChange(true)}>Playing</button>
      <button type="button" aria-pressed={!isPlaying} onClick={() => onChange(false)}>Watching</button>
    </div>
  );
}

/**
 * Join with a name, for a Game Master who plays but hasn't joined yet.
 * @param props The name to suggest, the access key, and what to do once joined.
 * @returns Name form element.
 */
function JoinWithName({ suggestedName, accessKey, onNameSaved }: Pick<YouRowProps, 'suggestedName' | 'accessKey' | 'onNameSaved'>) {
  const [name, setName] = useState(suggestedName);
  const [error, setError] = useState('');

  async function handleJoin(event: FormEvent) {
    event.preventDefault();
    const result = await submitPlayerName(name, '', accessKey);
    if (result.ok) onNameSaved(result.playerId, result.name);
    else setError(result.error);
  }

  return (
    <form className="lobby-you-join" onSubmit={handleJoin}>
      <input {...NO_AUTOFILL} className="lobby-input" aria-label="Your name" placeholder="Your name" value={name}
        maxLength={MAX_PLAYER_NAME_LENGTH} onChange={(event) => setName(event.target.value)} />
      <button type="submit" className="lobby-small-button">Join</button>
      {error && <p className="lobby-error" role="alert">{error}</p>}
    </form>
  );
}

/**
 * Your own row: your name with a way to change it, and for the Game Master, Playing / Watching.
 * @param props Who you are, whether you play, and how to save a name.
 * @returns You row element.
 */
export function YouRow({ you, colour, playing, suggestedName, accessKey, onNameSaved }: YouRowProps) {
  const [renaming, setRenaming] = useState(false);
  const isPlaying = playing?.isPlaying ?? true;
  return (
    <div className="lobby-you">
      {you && (
        <>
          <PlayerAvatar name={you.name} colour={colour} />
          <span className="lobby-you-name name-cut">{you.name}</span>
          <button type="button" className="lobby-icon-button" aria-label="Change your name" onClick={() => setRenaming(true)}>
            <LineIcon name="pencil" />
          </button>
        </>
      )}
      {!you && isPlaying && <JoinWithName suggestedName={suggestedName} accessKey={accessKey} onNameSaved={onNameSaved} />}
      {!isPlaying && <span className="lobby-sub">You're watching. Switch to Playing to join in.</span>}
      {playing && <PlayingSwitch isPlaying={playing.isPlaying} onChange={playing.onChange} />}
      {renaming && you && (
        <NameSheet currentName={you.name} playerId={you.id} accessKey={accessKey} onSaved={onNameSaved} onClose={() => setRenaming(false)} />
      )}
    </div>
  );
}
