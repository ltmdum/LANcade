import React, { useState, useEffect, useRef, useMemo } from 'react';
import { PlayAgainPanel } from '../shared/components/PlayAgainPanel';
import { Panel } from '../shared/components/Panel';
import { VolumeNotice } from '../shared/components/VolumeNotice';
import { ScoreBoard } from '../shared/components/ScoreBoard';
import { QuickFireActivePanel } from './components/QuickFireActivePanel';
import { PlayerResults } from '../categoryclashshared/components/PlayerResults';
import { VotingPanel } from '../categoryclashshared/components/VotingPanel';
import { toggleVoteSelection } from '../categoryclashshared/utils/voting';
import { formatMs, getLocalRoundEnd } from '../shared/utils/time';
import { handleWordSubmission } from '../shared/utils/wordSubmission';
import { handleVoteSubmit } from '../shared/utils/voting';
import { handlePlayAgain } from '../shared/utils/roundActions';
import { playWarningSound, playOkaySound, playWinSound } from '../shared/utils/sounds';
import { buildWinnerMessage } from '../shared/utils/winnerMessage';
import confetti from 'canvas-confetti';
import {
  useTimerRefs,
  useFlashTrigger,
  useClearCountdown,
  useNotifyFinish,
} from '../shared/hooks/useGameUtils';
import { useCountdownTick } from '../shared/hooks/useCountdownTick';
import { useClockSkew } from '../shared/hooks/useClockSkew';
import type { GameProps } from '../shared/types/GameProps';
import type { CategoryClashState } from '@lancade/shared';
import './QuickFireGame.css';

interface QuickFireGameProps extends GameProps {
  serverState: CategoryClashState;
}

/**
 * Category Clash v1 gameplay surface.
 * @param props Game props from the plugin.
 * @returns Category Clash v1 game element.
 */
export function QuickFireGame({
  serverState,
  connection,
  playerId,
  playerName,
  accessKey,
  isAdmin,
  isParticipating,
  setShowConfig,
}: QuickFireGameProps) {
  const [wordInput, setWordInput] = useState('');
  const [flash, setFlash] = useState('');
  const [countdown, setCountdown] = useState('');
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [timeUp, setTimeUp] = useState(false);
  const [roundId, setRoundId] = useState<number | null>(null);
  const [voteSet, setVoteSet] = useState<Set<string>>(new Set());
  const [voteStatus, setVoteStatus] = useState('');
  const [status, setStatus] = useState('');
  const [actionStatus, setActionStatus] = useState('');
  const [submitStatus, setSubmitStatus] = useState<'success' | 'error' | ''>('');

  const { flashTimerRef, countdownTimerRef } = useTimerRefs();
  const finishSentRef = useRef<Set<number>>(new Set());

  const triggerFlash = useFlashTrigger(flashTimerRef, setFlash);
  const clearCountdown = useClearCountdown(countdownTimerRef, setCountdown);
  const notifyFinish = useNotifyFinish(playerId, accessKey, finishSentRef);

  useCountdownTick(remainingMs);

  const round = serverState.round;
  const players = serverState.players || [];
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

  /** IDs of words that belong to the current player, used to exclude them from the voting list. */
  const myWordIds = useMemo(() => {
    const myGroup = (round.wordsByPlayer || []).find((g) => g.playerId === playerId);
    return new Set((myGroup?.words || []).map((w) => w.id));
  }, [round.wordsByPlayer, playerId]);

  /** Anonymous words the current player is allowed to vote on. */
  const voteWords = useMemo(
    () => (round.anonymousWords || []).filter((w) => !myWordIds.has(w.id)),
    [round.anonymousWords, myWordIds]
  );

  const clockSkewMs = useClockSkew(serverState.serverTime);

  useEffect(() => {
    if (!playerId || round.state !== 'active' || !round.durationMs) {
      clearCountdown();
      setTimeUp(false);
      setRoundId(null);
      finishSentRef.current.clear();
      setWordInput('');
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
  }, [round.id, round.state, round.durationMs, round.endsAt, clockSkewMs, playerId, roundId, clearCountdown, notifyFinish, countdownTimerRef]);

  useEffect(() => {
    setStatus('');
    setSubmitStatus('');
    setVoteStatus('');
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

  async function onPlayAgain() {
    setActionStatus('');
    const result = await handlePlayAgain(round.durationMs!, accessKey);
    setActionStatus(result.statusMessage);
    if (result.success) {
      setShowConfig(false);
    }
  }

  async function onWordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('');
    setSubmitStatus('');

    if (timeUp) {
      triggerFlash('error');
      setStatus('Time is up.');
      setSubmitStatus('error');
      setWordInput('');
      return;
    }

    if (!round.letter) {
      throw new Error('round.letter must exist during active round');
    }

    const result = await handleWordSubmission(wordInput, {
      playerId,
      accessKey,
      letter: round.letter,
    });

    triggerFlash(result.success ? 'success' : 'error');
    result.success ? playOkaySound() : playWarningSound();
    setStatus(result.statusMessage);
    setSubmitStatus(result.success ? 'success' : 'error');
    setWordInput('');
  }

  function handleWordInputChange(value: string) {
    setWordInput(value);
    setSubmitStatus('');
  }

  function onToggleVote(wordId: string) {
    setVoteSet((prev) => toggleVoteSelection(prev, wordId));
  }

  async function onVoteSubmit() {
    setVoteStatus('');
    const result = await handleVoteSubmit({
      playerId,
      accessKey,
      payload: Array.from(voteSet),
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
  }

  const showView = round.letter && ['active', 'voting', 'results'].includes(round.state);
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
        <QuickFireActivePanel
          letter={round.letter}
          countdown={countdown}
          statusMessage={statusMessage}
          connection={connection}
          playerName={playerName}
          myScore={myScore}
          isAdmin={isAdmin}
          isParticipating={isParticipating}
          timeUp={timeUp}
          wordInput={wordInput}
          submitStatus={submitStatus}
          onWordInputChange={handleWordInputChange}
          onWordSubmit={onWordSubmit}
          onNewLetter={onPlayAgain}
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
          isParticipating={isParticipating}
        />
      )}

      {round.state === 'results' && (
        <>
          {Object.keys(round.resultsByPlayer || {}).length === 0 ? (
            <Panel title="Results">
              <p>No results — nobody submitted any words this round.</p>
            </Panel>
          ) : (
            <>
              <div className="game-result-winner">
                {buildWinnerMessage(round.winnerNames, playerName || null)}
              </div>
              <ScoreBoard
                title="Final Scores"
                players={players.filter((p) => round.participants.includes(p.id))}
                scores={finalScores}
                winnerIds={round.winnerIds}
              />
              {results && <PlayerResults words={results.words} />}
            </>
          )}
          {isAdmin && (
            <PlayAgainPanel
              onPlayAgain={onPlayAgain}
              onBackToConfig={() => setShowConfig(true)}
              status={actionStatus}
            />
          )}
        </>
      )}
    </div>
  );
}
