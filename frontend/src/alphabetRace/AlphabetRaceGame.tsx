import React, { useState, useEffect, useRef } from 'react';
import { Panel } from '../shared/components/Panel';
import { PlayAgainPanel } from '../shared/components/PlayAgainPanel';
import { RacingPanel } from './components/RacingPanel';
import { AlphabetVotingPanel } from './components/AlphabetVotingPanel';
import { LetterProgress } from './components/LetterProgress';
import { ScoreBoard } from '../shared/components/ScoreBoard';
import { submitWord, gameAction, refusalReason } from '../shared/utils/api';
import { handleVoteSubmit } from '../shared/utils/voting';
import { handlePlayAgain } from '../shared/utils/roundActions';
import { VolumeNotice } from '../shared/components/VolumeNotice';
import confetti from 'canvas-confetti';
import { playWarningSound, playWinSound, warmupAudio } from '../shared/utils/sounds';
import { buildWinnerMessage } from '../shared/utils/winnerMessage';
import { useTimerRefs, useFlashTrigger } from '../shared/hooks/useGameUtils';
import { useClockSkew } from '../shared/hooks/useClockSkew';
import type { GameProps } from '../shared/types/GameProps';
import type { AlphabetRaceState, AlphabetRaceMatchState, PlayerInfo } from '@lancade/shared';
import './AlphabetRaceGame.css';

interface AlphabetRaceGameProps extends GameProps {
  serverState: AlphabetRaceState;
}

/**
 * Derive computed state from server state and player info.
 * @param match Current match state.
 * @param playerId Current player ID.
 * @returns Computed booleans for rendering decisions.
 */
function deriveMatchFlags(match: AlphabetRaceState['match'], playerId: string) {
  return {
    isParticipant: !!playerId && match.participants.includes(playerId),
    isIneligible: !!playerId && match.ineligiblePlayerIds.includes(playerId),
    isSubmitter: !!playerId && match.submittedBy === playerId,
    hasVoted: playerId ? match.votedPlayerIds.includes(playerId) : false,
  };
}

/**
 * Alphabet Race gameplay surface.
 * Orchestrates racing, voting, and finished phases.
 * @param props Game props from the plugin.
 * @returns Alphabet Race game element.
 */
export function AlphabetRaceGame({
  serverState,
  playerId,
  playerName,
  accessKey,
  isGameMaster,
  isParticipating,
  setShowConfig,
}: AlphabetRaceGameProps) {
  const [wordInput, setWordInput] = useState('');
  const [status, setStatus] = useState('');
  const [submitStatus, setSubmitStatus] = useState<'success' | 'error' | ''>('');
  const [voteStatus, setVoteStatus] = useState('');

  function handleWordInputChange(value: string) {
    setWordInput(value);
    setSubmitStatus('');
  }
  const [flash, setFlash] = useState('');
  const [gameMasterStatus, setGameMasterStatus] = useState('');
  const clockSkewMs = useClockSkew(serverState.serverTime);

  const { flashTimerRef } = useTimerRefs();
  const triggerFlash = useFlashTrigger(flashTimerRef, setFlash);

  const match = serverState.match;
  const players = serverState.players || [];
  const flags = deriveMatchFlags(match, playerId);

  const prevStateRef = useRef<string | null>(null);
  const prevLetterIndexRef = useRef<number | null>(null);
  const prevSubmittedByRef = useRef<string | null>(null);

  useEffect(() => {
    prevStateRef.current = null;
    prevLetterIndexRef.current = null;
    prevSubmittedByRef.current = null;
  }, [match.id]);

  useEffect(() => {
    if (prevStateRef.current === 'voting' && match.state === 'racing') {
      const letterAdvanced = match.currentLetterIndex !== prevLetterIndexRef.current;
      if (letterAdvanced) {
        setStatus('');
        setSubmitStatus('');
        setVoteStatus('');
        setWordInput('');
      } else if (prevSubmittedByRef.current === playerId) {
        triggerFlash('error');
        playWarningSound();
        setStatus('Your word was rejected.');
        setSubmitStatus('error');
        setVoteStatus('');
        setWordInput('');
      } else {
        setVoteStatus('');
        setWordInput('');
      }
    } else if (match.state !== 'voting') {
      setStatus('');
      setSubmitStatus('');
      setVoteStatus('');
      setWordInput('');
    }
    prevStateRef.current = match.state;
    prevLetterIndexRef.current = match.currentLetterIndex;
    prevSubmittedByRef.current = match.submittedBy;
  }, [match.currentLetterIndex, match.currentLetter, match.state, match.submittedBy]);

  const prevMatchStateRef = useRef(match.state);

  useEffect(() => {
    if (
      match.state === 'finished' &&
      prevMatchStateRef.current !== 'finished' &&
      match.winnerIds.length > 0 &&
      match.winnerIds.includes(playerId)
    ) {
      playWinSound();
      confetti({ particleCount: 100, spread: 80, origin: { y: 0.6 } });
      confetti({ particleCount: 100, spread: 80, origin: { x: 1, y: 0.6 } });
    }
    prevMatchStateRef.current = match.state;
  }, [match.state, match.winnerIds, playerId]);

  useEffect(() => {
    warmupAudio();
  }, []);

  useEffect(() => {
    return () => { if (flashTimerRef.current) clearTimeout(flashTimerRef.current); };
  }, [flashTimerRef]);

  if (match.state === 'idle') return <Panel><VolumeNotice /></Panel>;

  return (
    <AlphabetRaceLayout
      match={match}
      players={players}
      playerId={playerId}
      playerName={playerName}
      isGameMaster={isGameMaster}
      flags={flags}
      flash={flash}
      status={status}
      submitStatus={submitStatus}
      voteStatus={voteStatus}
      gameMasterStatus={gameMasterStatus}
      clockSkewMs={clockSkewMs}
      wordInput={wordInput}
      onWordInputChange={handleWordInputChange}
      onWordSubmit={buildWordSubmitHandler({ wordInput, playerId, accessKey, setStatus, setWordInput, setSubmitStatus, triggerFlash })}
      onVote={buildVoteHandler({ playerId, accessKey, setVoteStatus, triggerFlash })}
      onRestart={buildRestartHandler({ match, accessKey, setGameMasterStatus, setShowConfig })}
      onSkipLetter={buildSkipHandler({ accessKey, setGameMasterStatus })}
      setShowConfig={setShowConfig}
      isParticipating={isParticipating}
    />
  );
}

interface WordSubmitHandlerConfig {
  wordInput: string;
  playerId: string;
  accessKey: string;
  setStatus: (s: string) => void;
  setWordInput: (s: string) => void;
  setSubmitStatus: (s: 'success' | 'error' | '') => void;
  triggerFlash: (type: string) => void;
}

/**
 * Build the word submission handler function.
 * @param config Configuration for the handler.
 * @returns Form submit handler.
 */
function buildWordSubmitHandler(config: WordSubmitHandlerConfig) {
  return async (e: React.FormEvent) => {
    e.preventDefault();
    config.setStatus('');
    config.setSubmitStatus('');

    const trimmedWord = config.wordInput.trim();
    if (!trimmedWord) return;

    try {
      const { ok, data } = await submitWord(config.playerId, trimmedWord, config.accessKey);
      if (ok) {
        config.triggerFlash('success');
        config.setStatus('Submitted. Waiting for votes...');
        config.setSubmitStatus('success');
      } else {
        config.triggerFlash('error');
        playWarningSound();
        config.setStatus(
          refusalReason(data) === 'used_in_previous_game'
            ? 'That word was used in a previous game.'
            : ('error' in data && data.error) || 'Could not submit word.'
        );
        config.setSubmitStatus('error');
      }
    } catch {
      config.triggerFlash('error');
      playWarningSound();
      config.setStatus('Could not submit word.');
      config.setSubmitStatus('error');
    }
    config.setWordInput('');
  };
}

interface VoteHandlerConfig {
  playerId: string;
  accessKey: string;
  setVoteStatus: (s: string) => void;
  triggerFlash: (type: string) => void;
}

/**
 * Build the vote submission handler function.
 * @param config Configuration for the handler.
 * @returns Vote handler function.
 */
function buildVoteHandler(config: VoteHandlerConfig) {
  return async (decision: 'accept' | 'reject') => {
    config.setVoteStatus('');
    const result = await handleVoteSubmit({
      playerId: config.playerId,
      accessKey: config.accessKey,
      payload: { decision },
      errorMessages: {
        notEligible: 'You are not eligible to vote.',
        alreadyVoted: 'You have already voted.',
        failed: 'Could not submit vote.',
      },
      successMessage: 'Vote submitted.',
    });

    if (!result.success) {
      config.triggerFlash('error');
    }
    config.setVoteStatus(result.statusMessage);
  };
}

interface RestartHandlerConfig {
  match: AlphabetRaceState['match'];
  accessKey: string;
  setGameMasterStatus: (s: string) => void;
  setShowConfig: (show: boolean) => void;
}

/**
 * Build the restart handler for playing again.
 * @param config Configuration for the handler.
 * @returns Restart handler function.
 */
function buildRestartHandler(config: RestartHandlerConfig) {
  return async () => {
    config.setGameMasterStatus('');
    const result = await handlePlayAgain(config.match.voteTimeoutMs, config.accessKey);
    config.setGameMasterStatus(result.statusMessage);
    if (result.success) {
      config.setShowConfig(false);
    }
  };
}

/**
 * Build the skip letter handler for Game Master.
 * @param config Configuration for the handler.
 * @returns Skip handler function.
 */
function buildSkipHandler(config: { accessKey: string; setGameMasterStatus: (s: string) => void }) {
  return async () => {
    config.setGameMasterStatus('');
    try {
      const { ok, data } = await gameAction('', { type: 'skipLetter' }, config.accessKey);
      if (!ok) {
        config.setGameMasterStatus(('error' in data && data.error) || 'Could not skip letter.');
      }
    } catch {
      config.setGameMasterStatus('Could not skip letter.');
    }
  };
}

/** Computed match flags for the current player. */
interface MatchFlags {
  isParticipant: boolean;
  isIneligible: boolean;
  isSubmitter: boolean;
  hasVoted: boolean;
}

interface AlphabetRaceLayoutProps {
  match: AlphabetRaceMatchState;
  players: PlayerInfo[];
  playerId: string;
  playerName: string;
  isGameMaster: boolean;
  isParticipating: boolean;
  flags: MatchFlags;
  flash: string;
  status: string;
  submitStatus: 'success' | 'error' | '';
  voteStatus: string;
  gameMasterStatus: string;
  clockSkewMs: number;
  wordInput: string;
  onWordInputChange: (value: string) => void;
  onWordSubmit: (e: React.FormEvent) => void;
  onVote: (decision: 'accept' | 'reject') => void;
  onRestart: () => void;
  onSkipLetter?: () => void;
  setShowConfig: (show: boolean) => void;
}

/**
 * Layout component for Alphabet Race rendering different panels per state.
 * @param props Layout props.
 * @returns Layout element.
 */
function AlphabetRaceLayout(props: AlphabetRaceLayoutProps) {
  const { match, players, isGameMaster, isParticipating, flags } = props;
  if (!flags.isParticipant && !isGameMaster) {
    return (
      <Panel title="Game in Progress">
        <p>Waiting for next game...</p>
      </Panel>
    );
  }

  const isFinished = match.state === 'finished';

  return (
    <div className={props.flash ? `flash-${props.flash}` : ''}>
      <div className="alphabet-race-container">
        <PhasePanel match={match} flags={flags} isGameMaster={isGameMaster} isParticipating={isParticipating} props={props} />

        {isFinished && (
          <div className="game-result-winner">
            {buildWinnerMessage(match.winnerNames, props.playerName || null)}
          </div>
        )}

        {!isFinished && (
          <LetterProgress
            letterSequence={match.letterSequence}
            currentLetterIndex={match.currentLetterIndex}
            completedCount={match.completedCount}
          />
        )}

        <ScoreBoard
          title={isFinished ? 'Final Scores' : 'Live Scores'}
          players={players.filter((p) => match.participants.includes(p.id))}
          scores={match.scores}
          ineligiblePlayerIds={match.ineligiblePlayerIds}
          winnerIds={isFinished ? match.winnerIds : undefined}
        />

        {isGameMaster && isFinished && (
          <PlayAgainPanel
            onPlayAgain={props.onRestart}
            onBackToConfig={() => props.setShowConfig(true)}
            status={props.gameMasterStatus}
            title="Next Steps"
          />
        )}
      </div>
    </div>
  );
}

interface PhasePanelProps {
  match: AlphabetRaceMatchState;
  flags: MatchFlags;
  isGameMaster: boolean;
  isParticipating: boolean;
  props: AlphabetRaceLayoutProps;
}

/**
 * Render the correct panel for the current match phase.
 * @param params Phase panel params.
 * @returns Phase-specific panel element or null.
 */
function PhasePanel({ match, flags, isGameMaster, isParticipating, props }: PhasePanelProps) {
  if (match.state === 'racing') {
    return (
      <RacingPanel
        currentLetter={match.currentLetter}
        category={match.category}
        isEligible={!flags.isIneligible}
        isParticipating={isParticipating}
        isGameMaster={isGameMaster}
        wordInput={props.wordInput}
        statusMessage={props.status}
        submitStatus={props.submitStatus}
        onWordInputChange={props.onWordInputChange}
        onWordSubmit={props.onWordSubmit}
        onSkipLetter={props.onSkipLetter}
      />
    );
  }

  if (match.state === 'voting') {
    return (
      <AlphabetVotingPanel
        submittedWord={match.submittedWord}
        submittedByName={match.submittedByName}
        voteEndsAt={match.voteEndsAt}
        clockSkewMs={props.clockSkewMs}
        isSubmitter={flags.isSubmitter}
        isParticipating={isParticipating}
        hasVoted={flags.hasVoted}
        voteStatus={props.voteStatus}
        votesAccept={match.votesAccept}
        votesReject={match.votesReject}
        eligibleVoterCount={match.eligibleVoterCount}
        onVote={props.onVote}
      />
    );
  }

  if (match.state === 'finished') {
    return null;
  }

  return null;
}
