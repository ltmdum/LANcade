import { useState, type FormEvent } from 'react';
import { MAX_PLAYER_NAME_LENGTH } from '@lancade/shared';
import { Sheet } from '../Sheet';
import { submitPlayerName } from '../../utils/playerName';
import { NO_AUTOFILL } from '../../utils/noAutofill';

interface NameSheetProps {
  /** The name this device's player has now. */
  currentName: string;
  playerId: string;
  accessKey: string;
  /** Called with the saved name once the server accepts it. */
  onSaved: (playerId: string, name: string) => void;
  onClose: () => void;
}

/**
 * A sheet for changing your name. Medals follow you to the new name.
 * @param props The current name, who you are, and what to do once saved or closed.
 * @returns Name sheet element.
 */
export function NameSheet({ currentName, playerId, accessKey, onSaved, onClose }: NameSheetProps) {
  const [name, setName] = useState(currentName);
  const [error, setError] = useState('');

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    const result = await submitPlayerName(name, playerId, accessKey);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.playerId, result.name);
    onClose();
  }

  return (
    <Sheet label="Your name" onClose={onClose}>
      <form className="lobby-form" onSubmit={handleSave}>
        <label className="lobby-sheet-title" htmlFor="lobby-new-name">Your name</label>
        <input {...NO_AUTOFILL} id="lobby-new-name" className="lobby-input" value={name} maxLength={MAX_PLAYER_NAME_LENGTH}
          onChange={(event) => setName(event.target.value)} autoFocus />
        {error && <p className="lobby-error" role="alert">{error}</p>}
        <button type="submit" className="lobby-primary">Save</button>
      </form>
    </Sheet>
  );
}
