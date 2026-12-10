import { useState, type FormEvent } from 'react';
import { MAX_PLAYER_NAME_LENGTH } from '@lancade/shared';
import { submitPlayerName } from '../../utils/playerName';
import { NO_AUTOFILL } from '../../utils/noAutofill';

interface JoinFormProps {
  accessKey: string;
  /** The name last used on this device, to start with. */
  playerName: string;
  /** This device's player ID, or "" to join as someone new. */
  playerId: string;
  /** Called once the server accepts the name. */
  onNameSaved: (playerId: string, name: string) => void;
}

/**
 * Join the party under a name. Players are let in by the key in their invite link, so a name is
 * all it asks for.
 * @param props The access key, the name to start with, and what to do once joined.
 * @returns Join form element.
 */
export function JoinForm({ accessKey, playerName, playerId, onNameSaved }: JoinFormProps) {
  const [name, setName] = useState(playerName);
  const [error, setError] = useState('');

  async function handleJoin(event: FormEvent) {
    event.preventDefault();
    setError('');
    const result = await submitPlayerName(name, playerId, accessKey);
    if (result.ok) onNameSaved(result.playerId, result.name);
    else setError(result.error);
  }

  return (
    <form className="lobby-form" onSubmit={handleJoin}>
      <input {...NO_AUTOFILL} className="lobby-input join-input" aria-label="Your name" placeholder="Your name" value={name}
        maxLength={MAX_PLAYER_NAME_LENGTH} onChange={(event) => setName(event.target.value)} />
      {error && <p className="lobby-error" role="alert">{error}</p>}
      <button type="submit" className="lobby-primary">Join</button>
    </form>
  );
}
