import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { NineDashActivePanel } from './components/NineDashActivePanel';
import { NineDashResults } from './components/NineDashResults';
import { VotingPanel } from '../categoryclashshared/components/VotingPanel';
import { toggleVoteSelection } from '../categoryclashshared/utils/voting';
import { formatMs, getLocalRoundEnd } from '../shared/utils/time';
import { handleWordSubmission } from '../shared/utils/wordSubmission';
import { handleVoteSubmit } from '../shared/utils/voting';
import { handlePlayAgain } from '../shared/utils/roundActions';
import {
  useTimerRefs,
  useFlashTrigger,
  useClearCountdown,
  useNotifyFinish,
} from '../shared/hooks/useGameUtils';
import { useCountdownTick } from '../shared/hooks/useCountdownTick';
import { useClockSkew } from '../shared/hooks/useClockSkew';
import { playWarningSound, playOkaySound, playWinSound } from '../shared/utils/sounds';
import confetti from 'canvas-confetti';
import { Panel } from '../shared/components/Panel';
import { VolumeNotice } from '../shared/components/VolumeNotice';
import type { GameProps } from '../shared/types/GameProps';
import type { CategoryClashState } from '@lancade/shared';
import './NineDashGame.css';

interface NineDashGameProps extends GameProps {
  serverState: CategoryClashState;
}

/**
 * Round timer effect for Nine Dash. Counts down to the server's round deadline
 * (adjusted for clock skew) and updates the countdown display and timeUp flag.
 */
function useRoundTimer(
  round: CategoryClashState['round'],
  playerId: string,
  clockSkewMs: number,
  clearCountdown: () => void,
  countdownTimerRef: React.MutableRefObject<ReturnType<typeof setInterval> | null>,
  notifyFinish: (roundId: number) => void,
  setCountdown: React.Dispatch<React.SetStateAction<string>>,
) {
  const [timeUp, setTimeUp] = useState(false);
  const [roundId, setRoundId] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);

  useEffect(() => {
    if (!playerId || round.state !== 'active' || !round.durationMs) {
      clearCountdown();
      setTimeUp(false);
      setRemainingMs(null);
      return;
    }
    if (roundId !== round.id) {
      setRoundId(round.id);
      setTimeUp(false);
      const endsAt = getLocalRoundEnd(round.endsAt, round.durationMs, clockSkewMs);
      const initialMs = Math.max(0, endsAt - Date.now());
      clearCountdown();
      setCountdown(formatMs(initialMs));
      setRemainingMs(initialMs);
      countdownTimerRef.current = setInterval(() => {
        const remaining = endsAt - Date.now();
        if (remaining <= 0) {
          setCountdown('00:00');
          setRemainingMs(0);
          clearCountdown();
          setTimeUp(true);
          notifyFinish(round.id);
          return;
        }
        setCountdown(formatMs(remaining));
        setRemainingMs(remaining);
      }, 250);
    }
  }, [round.id, round.state, round.durationMs, round.endsAt, clockSkewMs, playerId, roundId, clearCountdown, countdownTimerRef, notifyFinish, setCountdown]);

  return { timeUp, setTimeUp, remainingMs };
}

/** Main game component for Nine Dash. */
export function NineDashGame({
  serverState,
  playerId,
  playerName,
  accessKey,
  isGameMaster,
  isParticipating,
  setShowConfig,
}: NineDashGameProps) {
  const [countdown, setCountdown] = useState('');
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [flash, setFlash] = useState('');
  const [voteSet, setVoteSet] = useState<Set<string>>(new Set());
  const [voteStatus, setVoteStatus] = useState('');
  const [status, setStatus] = useState('');
  const [actionStatus, setActionStatus] = useState('');
  const [submitStatus, setSubmitStatus] = useState<'success' | 'error' | ''>('');
  const [inputHint, setInputHint] = useState('');

  const { flashTimerRef, countdownTimerRef } = useTimerRefs();
  const finishSentRef = useRef<Set<number>>(new Set());

  const triggerFlash = useFlashTrigger(flashTimerRef, setFlash);
  const clearCountdown = useClearCountdown(countdownTimerRef, setCountdown);
  const notifyFinish = useNotifyFinish(playerId, accessKey, finishSentRef);

  const clockSkewMs = useClockSkew(serverState.serverTime);
  const { timeUp, remainingMs } = useRoundTimer(
    serverState.round, playerId, clockSkewMs, clearCountdown, countdownTimerRef, notifyFinish, setCountdown,
  );

  useCountdownTick(remainingMs);

  const round = serverState.round;
  const players = serverState.players || [];
  const letters = round.letters || [];
  const sourceWord = round.sourceWord || '';
  const scoresByPlayer = round.scoresByPlayer || {};
  const myScore = playerId ? scoresByPlayer[playerId] || 0 : 0;
  const hasVoted = round.votesSubmittedIds?.includes(playerId) || false;
  const results = round.resultsByPlayer?.[playerId] || null;

  const prevRoundStateRef = useRef(round.state);

  useEffect(() => {
    if (
      round.state === 'results' &&
      prevRoundStateRef.current !== 'results' &&
      round.winnerIds.length > 0 &&
      round.winnerIds.includes(playerId)
    ) {
      playWinSound();
      confetti({ particleCount: 100, spread: 80, origin: { y: 0.6 } });
      confetti({ particleCount: 100, spread: 80, origin: { x: 1, y: 0.6 } });
    }
    prevRoundStateRef.current = round.state;
  }, [round.state, round.winnerIds, playerId]);

  /** Final scores keyed by player id, derived from the authoritative results. */
  const finalScores = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(round.resultsByPlayer || {}).map(([id, result]) => [id, result.finalScore])
      ),
    [round.resultsByPlayer]
  );

  const myWords = useMemo(() => {
    const myGroup = (round.wordsByPlayer || []).find((group) => group.playerId === playerId);
    return (myGroup?.words || []).map((entry) => ({
      id: entry.id,
      word: entry.word,
      points: entry.word.length * (entry.word.toUpperCase() === sourceWord.toUpperCase() ? 2 : 1),
    }));
  }, [round.wordsByPlayer, playerId, sourceWord]);

  const myWordIds = useMemo(() => new Set(myWords.map((entry) => entry.id)), [myWords]);

  const voteWords = useMemo(
    () => (round.anonymousWords || []).filter((word) => !myWordIds.has(word.id)),
    [round.anonymousWords, myWordIds]
  );

  const wordInput = useMemo(
    () => selectedIndices.map((i) => letters[i]).join(''),
    [selectedIndices, letters],
  );

  useEffect(() => {
    setStatus('');
    setSubmitStatus('');
    setVoteStatus('');
  }, [round.id]);

  useEffect(() => {
    setSelectedIndices([]);
  }, [round.id]);

  useEffect(() => {
    if (round.state !== 'voting') {
      setVoteSet(new Set());
    }
  }, [round.id, round.state]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      clearCountdown();
    };
  }, [flashTimerRef, clearCountdown]);

  const onPlayAgain = useCallback(async () => {
    setActionStatus('');
    const result = await handlePlayAgain(round.durationMs!, accessKey);
    setActionStatus(result.statusMessage);
    if (result.success) {
      setShowConfig(false);
    }
  }, [round.durationMs, accessKey, setShowConfig]);

  const onTileClick = useCallback((index: number) => {
    setInputHint('');
    setSelectedIndices((prev) => {
      if (prev.includes(index)) return prev;
      return [...prev, index];
    });
    setSubmitStatus('');
  }, []);

  const onBackspace = useCallback(() => {
    setSelectedIndices((prev) => prev.slice(0, -1));
    setSubmitStatus('');
  }, []);

  const onClear = useCallback(() => {
    setSelectedIndices([]);
    setSubmitStatus('');
  }, []);

  const onInputClick = useCallback(() => {
    setInputHint('Tap the letters in the grid to type');
  }, []);

  const onWordSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('');
    setSubmitStatus('');

    if (timeUp) {
      triggerFlash('error');
      setStatus('Time is up.');
      setSubmitStatus('error');
      setSelectedIndices([]);
      return;
    }

    const result = await handleWordSubmission(wordInput, {
      playerId,
      accessKey,
      validate: (word) => {
        const trimmed = word.trim();
        if (!trimmed) {
          return { valid: false, errorMessage: 'Select some letters first.' };
        }
        return { valid: true, trimmedWord: trimmed };
      },
    });

    triggerFlash(result.success ? 'success' : 'error');
    result.success ? playOkaySound() : playWarningSound();
    setStatus(result.success ? 'Word accepted.' : result.statusMessage);
    setSubmitStatus(result.success ? 'success' : 'error');
    // Reset the board whether the word was accepted or rejected, so the next
    // word starts from a clean selection.
    setSelectedIndices([]);
  }, [timeUp, triggerFlash, playerId, accessKey, wordInput, letters]);

  const onToggleVote = useCallback((wordId: string) => {
    setVoteSet((prev) => toggleVoteSelection(prev, wordId));
  }, []);

  const onVoteSubmit = useCallback(async () => {
    setVoteStatus('');
    const result = await handleVoteSubmit({
      playerId,
      accessKey,
      payload: { downvotedWordIds: Array.from(voteSet) },
      errorMessages: {
        notEligible: 'You must submit words to vote.',
        alreadyVoted: 'You have already voted.',
        failed: 'Could not submit votes.',
      },
      successMessage: 'Votes submitted.',
    });

    if (!result.success) {
      triggerFlash('error');
    }
    setVoteStatus(result.success ? 'Votes submitted. Waiting for others...' : result.statusMessage);
  }, [playerId, accessKey, voteSet, triggerFlash]);

  const showView = letters.length > 0 && ['active', 'voting', 'results'].includes(round.state);
  if (!showView) {
    return (
      <Panel>
        <VolumeNotice />
      </Panel>
    );
  }

  const statusMessage = status || (timeUp ? 'Time is up. Waiting for others...' : '');

  return (
    <div className={flash ? `flash-${flash}` : ''}>
      {round.state === 'active' && (
        <NineDashActivePanel
          letters={letters}
          countdown={countdown}
          statusMessage={statusMessage}
          playerName={playerName}
          myScore={myScore}
          myWords={myWords}
          isParticipating={isParticipating}
          timeUp={timeUp}
          wordInput={wordInput}
          selectedIndices={selectedIndices}
          submitStatus={submitStatus}
          inputHint={inputHint}
          onTileClick={onTileClick}
          onBackspace={onBackspace}
          onClear={onClear}
          onInputClick={onInputClick}
          onWordSubmit={onWordSubmit}
        />
      )}

      {round.state === 'voting' && (
        <VotingPanel
          words={voteWords}
          voteSet={voteSet}
          onToggleVote={onToggleVote}
          onSubmitVotes={onVoteSubmit}
          hasVoted={hasVoted}
          voteStatus={voteStatus}
          title="Downvote Words You Disagree With"
          description="Reject words that are not valid."
          isParticipating={isParticipating}
        />
      )}

      {round.state === 'results' && (
        <NineDashResults
          finalScores={finalScores}
          players={players}
          winnerNames={round.winnerNames}
          winnerIds={round.winnerIds}
          participants={round.participants}
          results={results}
          playerName={playerName}
          sourceWord={sourceWord}
          isGameMaster={isGameMaster}
          actionStatus={actionStatus}
          onPlayAgain={onPlayAgain}
          onBackToConfig={() => setShowConfig(true)}
        />
      )}
    </div>
  );
}
