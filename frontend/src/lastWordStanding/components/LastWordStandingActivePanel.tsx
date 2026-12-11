import React from 'react';
import { Panel } from '../../shared/components/Panel';
import { LetterDisplay } from '../../shared/components/LetterDisplay';
import { WordSubmitForm } from '../../shared/components/WordSubmitForm';
import './LastWordStandingActivePanel.css';
import { StatusLine } from '../../shared/components/StatusLine';
import { TurnAlert } from '../../shared/components/TurnAlert';

interface LastWordStandingActivePanelProps {
  playerName: string;
  currentPlayerName: string;
  lastChance: boolean;
  letter: string | null;
  countdown: string;
  statusMessage: string;
  isCurrentPlayer: boolean;
  isEliminated: boolean;
  canComeBack?: boolean;
  isParticipating?: boolean;
  wordInput: string;
  submitStatus?: 'success' | 'error' | '';
  onWordInputChange: (value: string) => void;
  onWordSubmit: (e: React.FormEvent) => void;
}

/**
 * Active turn panel for Last Word Standing.
 * @param props Active panel props.
 * @returns Active panel element.
 */
export function LastWordStandingActivePanel({
  playerName,
  currentPlayerName,
  lastChance,
  letter,
  countdown,
  statusMessage,
  isCurrentPlayer,
  isEliminated,
  canComeBack = false,
  isParticipating = true,
  wordInput,
  submitStatus = '',
  onWordInputChange,
  onWordSubmit,
}: LastWordStandingActivePanelProps) {
  const statusClass = submitStatus ? `wordrush-active-status text-${submitStatus}` : 'wordrush-active-status';
  const myTurn = isParticipating && isCurrentPlayer && !isEliminated;

  return (
    <Panel className="wordrush-active-panel">
      <div className="wordrush-active-tags">
        {isParticipating && <span className="tag">Player: {playerName}</span>}
        <span className="tag">Current Turn: {currentPlayerName}</span>
        {lastChance && !myTurn && <span className="tag wordrush-active-last-chance">Last Chance</span>}
      </div>
      {myTurn && (
        <TurnAlert key={`${letter}-${lastChance}`} warning={lastChance}>{lastChance ? 'Last chance' : 'Your turn!'}</TurnAlert>
      )}
      <LetterDisplay letter={letter} countdown={countdown} showCountdown />
      <StatusLine className={statusClass} message={statusMessage} />
      {myTurn && (
        <WordSubmitForm
          value={wordInput}
          onChange={onWordInputChange}
          onSubmit={onWordSubmit}
          letter={letter}
          statusType={submitStatus || undefined}
        />
      )}
      {isParticipating && isEliminated && (
        <p className="wordrush-active-eliminated">
          {canComeBack
            ? "You're out for now but may come back in if everyone else fails!"
            : "You've been eliminated. Watching the rest of the game."}
        </p>
      )}
    </Panel>
  );
}
