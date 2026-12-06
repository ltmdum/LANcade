import { useState, useEffect, useMemo, useRef } from 'react';
import { Panel } from '../shared/components/Panel';
import { PlayAgainPanel } from '../shared/components/PlayAgainPanel';
import { RevealPanel } from '../undercovershared/components/RevealPanel';
import { UndercoverSubmitPanel } from './components/UndercoverSubmitPanel';
import { UndercoverWordList } from '../undercovershared/components/UndercoverWordList';
import { UndercoverVotePanel } from '../undercovershared/components/UndercoverVotePanel';
import { UndercoverGuessPanel } from '../undercovershared/components/UndercoverGuessPanel';
import { UndercoverResultDisplay } from './components/UndercoverResultDisplay';
import { ScoreBoard } from '../shared/components/ScoreBoard';
import { handlePlayAgain } from '../shared/utils/roundActions';
import { VolumeNotice } from '../shared/components/VolumeNotice';
import confetti from 'canvas-confetti';
import { playOkaySound, playWarningSound, playWinSound, warmupAudio } from '../shared/utils/sounds';
import { buildWinnerMessage } from '../shared/utils/winnerMessage';
import type { GameProps } from '../shared/types/GameProps';
import type { UndercoverAgentState } from '@lancade/shared';
import './UndercoverAgentGame.css';

interface UndercoverAgentGameProps extends GameProps {
  serverState: UndercoverAgentState;
}

export function UndercoverAgentGame({
  serverState,
  playerId,
  playerName,
  accessKey,
  isGameMaster,
  isParticipating,
  setShowConfig,
}: UndercoverAgentGameProps) {
  const [gameMasterStatus, setGameMasterStatus] = useState('');
  const [serverScores, setServerScores] = useState<Record<string, number> | null>(null);

  const match = serverState.match;

  const playerLookup = useMemo(() => {
    const lookup: Record<string, string> = {};
    for (const player of serverState.players || []) {
      lookup[player.id] = player.name;
    }
    return lookup;
  }, [serverState.players]);

  useEffect(() => {
    setGameMasterStatus('');
    setServerScores(null);
  }, [match.id, match.state]);

  useEffect(() => {
    warmupAudio();
  }, []);

  const prevTurnPlayerIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (match.state !== 'submitting') return;
    if (
      match.currentTurnPlayerId === playerId &&
      prevTurnPlayerIdRef.current !== match.currentTurnPlayerId
    ) {
      playOkaySound();
    }
    prevTurnPlayerIdRef.current = match.currentTurnPlayerId;
  }, [match.state, match.currentTurnPlayerId, playerId]);

  useEffect(() => {
    prevTurnPlayerIdRef.current = null;
  }, [match.id]);

  const prevStateRef = useRef<UndercoverAgentState['match']['state'] | null>(null);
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
    if (
      prevStateRef.current !== 'guessing' &&
      match.state === 'guessing' &&
      match.undercoverPlayerId === playerId
    ) {
      playWarningSound();
    }
    prevStateRef.current = match.state;
  }, [match.state, match.undercoverPlayerId, playerId]);

  async function onRestart() {
    setGameMasterStatus('');
    const durationMs = 1000;
    const result = await handlePlayAgain(durationMs, accessKey);
    setGameMasterStatus(result.statusMessage);
    if (result.success) {
      setShowConfig(false);
    }
  }

  async function onNextWord() {
    setGameMasterStatus('');
    const result = await handlePlayAgain(1000, accessKey);
    setGameMasterStatus(result.statusMessage);
  }

  const showScores = serverScores || match.scores;

  const roundOver = match.finishReason !== null && (match.state === 'idle' || match.state === 'finished');
  const isGameOver = match.state === 'finished' && match.winnerIds.length > 0;

  return (
    <div className="undercover-container">
      <MatchPhaseContent
        match={match}
        playerId={playerId}
        accessKey={accessKey}
        playerLookup={playerLookup}
        isParticipating={isParticipating}
      />

      {isGameOver && (
        <div className="undercover-result-winner undercover-result-winner--civilians">
          {buildWinnerMessage(match.winnerNames, playerName || null)}
        </div>
      )}

      {(match.state !== 'idle' || roundOver) && (
        <ScoreBoard
	  title={isGameOver ? 'Final Scores' : 'Live Scores'}
          players={serverState.players}
          scores={showScores}
          targetScore={match.winningScore}
	  winnerIds={roundOver ? match.winnerIds : undefined}
	  roundPoints={roundOver ? match.roundPoints : undefined}
        />
      )}

      {roundOver && (
        <UndercoverResultDisplay
          undercoverPlayerId={match.undercoverPlayerId || ''}
          undercoverPlayerName={playerLookup[match.undercoverPlayerId || ''] || 'Unknown'}
          finishReason={match.finishReason}
          finalGuess={match.finalGuess}
          submissions={match.submissions}
          voteRounds={match.voteRounds}
          playerLookup={playerLookup}
          word={match.word}
        />
      )}

      {!roundOver && match.state === 'idle' && <Panel><VolumeNotice /></Panel>}

      {isGameMaster && match.state === 'idle' && match.winnerIds.length === 0 && (
        <div className="undercover-game-master-controls">
          <button type="button" className="btn btn-primary" onClick={onNextWord}>
            Next Word
          </button>
          {gameMasterStatus && <p className="undercover-turn-info">{gameMasterStatus}</p>}
        </div>
      )}

      {isGameMaster && isGameOver && (
        <PlayAgainPanel
          onPlayAgain={onRestart}
          onBackToConfig={() => setShowConfig(true)}
          status={gameMasterStatus}
          title="Game Over"
        />
      )}
    </div>
  );
}

interface MatchPhaseContentProps {
  match: UndercoverAgentState['match'];
  playerId: string;
  accessKey: string;
  playerLookup: Record<string, string>;
  isParticipating: boolean;
}

function MatchPhaseContent({
  match,
  playerId,
  accessKey,
  playerLookup,
  isParticipating,
}: MatchPhaseContentProps) {
  const hasRevealed = match.revealedPlayerIds.includes(playerId);
  const hasReadied = match.readyPlayerIds.includes(playerId);
  const currentTurnPlayerName = match.currentTurnPlayerId
    ? (playerLookup[match.currentTurnPlayerId] || 'Unknown')
    : 'Unknown';

  if (match.state === 'reveal') {
    if (!isParticipating) return null;
    return (
      <RevealPanel
        playerId={playerId}
        accessKey={accessKey}
        hasRevealed={hasRevealed}
        isUndercover={match.undercoverPlayerId === playerId}
        word={match.word}
        hasReadied={hasReadied}
      />
    );
  }

  if (match.state === 'submitting') {
    return (
      <>
        {isParticipating && (
          <UndercoverSubmitPanel
            playerId={playerId}
            accessKey={accessKey}
            isMyTurn={match.currentTurnPlayerId === playerId}
            currentTurnPlayerName={currentTurnPlayerName}
            hasSubmittedThisRound={match.roundSubmittedPlayerIds.includes(playerId)}
          />
        )}
        <UndercoverWordList submissions={match.submissions} />
      </>
    );
  }

  if (match.state === 'voting') {
    if (!isParticipating) {
      return <UndercoverWordList submissions={match.submissions} />;
    }
    return (
      <UndercoverVotePanel
        playerId={playerId}
        accessKey={accessKey}
        participants={match.participants}
        submissions={match.submissions}
        voteRounds={match.voteRounds}
        currentVoteRound={match.currentVoteRound}
        hasVoted={match.votedPlayerIds.includes(playerId)}
        playerLookup={playerLookup}
      />
    );
  }

  if (match.state === 'guessing' && match.undercoverPlayerId) {
    return (
      <>
        {isParticipating && (
          <UndercoverGuessPanel
            playerId={playerId}
            accessKey={accessKey}
            isUndercover={playerId === match.undercoverPlayerId}
            undercoverPlayerName={playerLookup[match.undercoverPlayerId] || 'Unknown'}
          />
        )}
        <UndercoverWordList submissions={match.submissions} />
      </>
    );
  }

  return null;
}
