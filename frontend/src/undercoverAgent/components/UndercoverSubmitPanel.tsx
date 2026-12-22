import React, { useState } from 'react';
import { Panel } from '../../shared/components/Panel';
import { submitWord, refusalReason } from '../../shared/utils/api';
import '../../mindMatch/components/SubmitPanel.css';
import { NO_AUTOFILL } from '../../shared/utils/noAutofill';
import { TurnAlert } from '../../shared/components/TurnAlert';

interface UndercoverSubmitPanelProps {
  playerId: string;
  accessKey: string;
  isMyTurn: boolean;
  currentTurnPlayerName: string;
  hasSubmittedThisRound: boolean;
}

export function UndercoverSubmitPanel({
  playerId,
  accessKey,
  isMyTurn,
  currentTurnPlayerName,
  hasSubmittedThisRound,
}: UndercoverSubmitPanelProps) {
  const [wordInput, setWordInput] = useState('');
  const [status, setStatus] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('');

    if (!wordInput.trim()) {
      setStatus('Please enter a word.');
      return;
    }

    try {
      const { ok, data } = await submitWord(playerId, wordInput.trim(), accessKey);
      if (!ok) {
        setStatus(refusalReason(data) === 'empty' ? 'Please enter a word.' : 'Could not submit word.');
        return;
      }
      setWordInput('');
    } catch {
      setStatus('Could not submit word.');
    }
  }

  return (
    <Panel title="Submit a Clue">
      {hasSubmittedThisRound ? (
        <p className="undercover-turn-info">
          You have submitted your clue this round. Waiting for{' '}
          <strong>{currentTurnPlayerName}</strong> to submit...
        </p>
      ) : isMyTurn ? (
        <div className="undercover-your-turn">
          <TurnAlert>Your turn!</TurnAlert>
          <p className="undercover-turn-info undercover-turn-info--active">Submit a one-word clue.</p>
          <form onSubmit={handleSubmit} className="submit-panel-form">
            <input {...NO_AUTOFILL}
              value={wordInput}
              onChange={(e) => setWordInput(e.target.value)}
              placeholder="Your clue word..."
              className="submit-panel-input"
              maxLength={100}
            />
            <button type="submit" className="btn btn-primary">
              Submit
            </button>
          </form>
        </div>
      ) : (
        <p className="undercover-turn-info">
          Waiting for <strong>{currentTurnPlayerName}</strong> to submit...
        </p>
      )}

      {status && <p className="undercover-turn-info">{status}</p>}
    </Panel>
  );
}
