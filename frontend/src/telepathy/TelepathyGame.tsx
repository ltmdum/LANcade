import { useEffect, useRef, useState } from 'react';
import type { TelepathyState } from '@lancade/shared';
import type { GameProps } from '../shared/types/GameProps';
import { gameAction } from '../shared/utils/api';
import { Panel } from '../shared/components/Panel';
import { VolumeNotice } from '../shared/components/VolumeNotice';
import confetti from 'canvas-confetti';
import { playPopSound, playWarningSound, playWinSound, warmupAudio } from '../shared/utils/sounds';
import './TelepathyGame.css';

function cardToFrequency(card: number): number {
  return 150 + (Math.log(card) / Math.log(100)) * 750;
}

interface TelepathyGameProps extends GameProps {
  serverState: TelepathyState;
}

interface Pile {
  top: number | null;
  under: number | null;
  /** Whether the top card was placed while this page was open. */
  isNew: boolean;
}

/**
 * Follow the shared pile as cards are placed on it.
 * @param lastPlaced The card most recently placed, or null when the pile is empty.
 * @returns The top card, the card it covered, and whether the top card is new.
 */
function usePile(lastPlaced: number | null): Pile {
  const [pile, setPile] = useState<Pile>({ top: lastPlaced, under: null, isNew: false });
  if (pile.top === lastPlaced) return pile;

  const next = lastPlaced === null
    ? { top: null, under: null, isNew: false }
    : { top: lastPlaced, under: pile.top, isNew: true };
  setPile(next);
  return next;
}

/** Idle phase — waiting for game to start. */
function IdlePhase() {
  return (
    <Panel>
      <VolumeNotice />
    </Panel>
  );
}

/** Won phase — congratulations with back-to-config button for Game Master. */
function WonPhase({ targetRound, isGameMaster, onBack }: {
  targetRound: number;
  isGameMaster: boolean;
  onBack: () => void;
}) {
  return (
    <div className="telepathy-won">
      <h2 className="telepathy-won-title">Congratulations!</h2>
      <p className="telepathy-won-message">
        All cards placed in round {targetRound} — you win!
      </p>
      {isGameMaster && (
        <button type="button" className="btn btn-primary telepathy-won-button" onClick={onBack}>
          Back to Menu
        </button>
      )}
    </div>
  );
}

/** Lost phase — shows who blocked whom and allows Game Master to continue. */
function LostPhase({ tp, isGameMaster, onProgress }: {
  tp: TelepathyState['telepathy'];
  isGameMaster: boolean;
  onProgress: () => void;
}) {
  const details = tp.lossDetails;
  const playerName = details?.placedByName ?? 'Unknown';
  const blockedName = details?.blockedByName ?? 'Unknown';

  return (
    <div className="telepathy-lost">
      <div className="telepathy-lost-flash">
        <h2 className="telepathy-lost-title">Round Lost!</h2>
        <p className="telepathy-lost-detail">
          {playerName} placed {details?.placedCard} but {blockedName} still has {details?.blockedCard}.
        </p>
        <p className="telepathy-lost-back">
          {tp.round === 1
            ? 'Round 1 — staying at 1 card per player.'
            : `Going back to ${tp.round - 1} card${tp.round - 1 !== 1 ? 's' : ''} per player.`}
        </p>
      </div>
      {isGameMaster && (
        <button type="button" className="btn btn-primary telepathy-lost-button" onClick={onProgress}>
          Continue
        </button>
      )}
    </div>
  );
}

/** Round complete phase — shared pile, round info, continue button for Game Master. */
function RoundCompletePhase({ tp, pile, isGameMaster, onProgress }: {
  tp: TelepathyState['telepathy'];
  pile: Pile;
  isGameMaster: boolean;
  onProgress: () => void;
}) {
  return (
    <div className="telepathy-round-complete">
      <SharedPile pile={pile} />
      <div className="telepathy-round-complete-banner">
        <h2 className="telepathy-round-complete-title">Round {tp.round} Complete!</h2>
      </div>
      {isGameMaster ? (
        <button type="button" className="btn btn-primary telepathy-round-complete-button" onClick={onProgress}>
          Continue to Round {tp.round + 1}
        </button>
      ) : (
        <p className="telepathy-round-complete-waiting">Waiting for the Game Master to continue...</p>
      )}
    </div>
  );
}

/** Active game view — shared pile, round info, player hand. */
function ActiveGame({ tp, pile, playerId, isParticipating, onPlace }: {
  tp: TelepathyState['telepathy'];
  pile: Pile;
  playerId: string;
  isParticipating: boolean;
  onPlace: () => void;
}) {
  const myHand = tp.hands?.[playerId] || [];

  let cardLabel = `${tp.round} card`;
  if (tp.round !== 1) cardLabel += 's';

  return (
    <div className="telepathy-container">
      <SharedPile pile={pile} />
      <div className="telepathy-info">
        Round {tp.round} &middot; {cardLabel} each
      </div>
      <CardCount placed={tp.totalPlaced} total={tp.totalCardsInRound} />
      <PlayerHand
        cards={myHand}
        onPlace={onPlace}
        canPlace={isParticipating && myHand.length > 0}
        isParticipating={isParticipating}
      />
    </div>
  );
}

/** Main game component for Telepathy — dispatches to phase sub-components. */
export function TelepathyGame({
  serverState,
  playerId,
  accessKey,
  isGameMaster,
  isParticipating,
  setShowConfig,
}: TelepathyGameProps) {
  const tp = serverState.telepathy;
  const pile = usePile(tp.lastPlaced);

  const prevPhaseRef = useRef(tp.phase);
  const prevLastPlacedRef = useRef(tp.lastPlaced);

  useEffect(() => {
    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = tp.phase;

    if (prevPhase !== tp.phase) {
      if (tp.phase === 'playing') {
        warmupAudio();
      } else if (tp.phase === 'lost' && tp.lossDetails?.placedByPlayerId === playerId) {
        playWarningSound();
      } else if (tp.phase === 'round_complete' || tp.phase === 'won') {
        playWinSound();
        confetti({ particleCount: 100, spread: 80, origin: { y: 0.6 } });
        confetti({ particleCount: 100, spread: 80, origin: { x: 1, y: 0.6 } });
      }
    }

    const prevLastPlaced = prevLastPlacedRef.current;
    prevLastPlacedRef.current = tp.lastPlaced;

    if (prevLastPlaced !== tp.lastPlaced && tp.lastPlaced !== null) {
      playPopSound(cardToFrequency(tp.lastPlaced));
    }
  }, [tp.phase, tp.lastPlaced, tp.lossDetails, playerId]);

  async function handlePlace() {
    await gameAction(playerId, { type: 'place' }, accessKey);
  }

  async function handleProgress() {
    await gameAction(playerId, { type: 'progress' }, accessKey);
  }

  switch (tp.phase) {
    case 'idle':
      return <IdlePhase />;
    case 'won':
      return <WonPhase targetRound={tp.targetRound} isGameMaster={isGameMaster} onBack={() => setShowConfig(true)} />;
    case 'lost':
      return <LostPhase tp={tp} isGameMaster={isGameMaster} onProgress={handleProgress} />;
    case 'round_complete':
      return <RoundCompletePhase tp={tp} pile={pile} isGameMaster={isGameMaster} onProgress={handleProgress} />;
    default:
      return <ActiveGame tp={tp} pile={pile} playerId={playerId} isParticipating={isParticipating} onPlace={handlePlace} />;
  }
}

/** Shared pile, with the card most recently placed on top and the one it covered underneath. */
function SharedPile({ pile }: { pile: Pile }) {
  // Keyed by card, so that each new card restarts the animation.
  return (
    <div className="telepathy-pile">
      <span className="telepathy-pile-label">Shared Pile</span>
      <div className="telepathy-pile-stack">
        {pile.under !== null && (
          <div className="telepathy-pile-card telepathy-pile-card-under" aria-hidden="true">{pile.under}</div>
        )}
        <div
          key={pile.top}
          className={`telepathy-pile-card telepathy-pile-card-top${pile.isNew ? ' telepathy-pile-card-new attention-burst' : ''}`}
        >
          {pile.top ?? '—'}
        </div>
      </div>
    </div>
  );
}

/** How many of the round's cards are on the pile, and how many are still in players' hands. */
function CardCount({ placed, total }: { placed: number; total: number }) {
  return (
    <div className="telepathy-count">
      <div className="telepathy-count-numbers">
        <span className="telepathy-count-placed"><strong>{placed}</strong> placed</span>
        <span className="telepathy-count-left"><strong>{total - placed}</strong> left</span>
      </div>
      <progress className="telepathy-count-bar" aria-label="Cards placed" value={placed} max={total} />
    </div>
  );
}

interface PlayerHandProps {
  cards: number[];
  onPlace: () => void;
  canPlace: boolean;
  isParticipating: boolean;
}

function PlayerHand({ cards, onPlace, canPlace, isParticipating }: PlayerHandProps) {
  if (cards.length === 0 && isParticipating) {
    return (
      <div className="telepathy-hand">
        <p className="telepathy-hand-empty">No cards to place. Waiting for others...</p>
      </div>
    );
  }

  if (!isParticipating) {
    if (cards.length === 0) {
      return null;
    }
    return null;
  }

  return (
    <div className="telepathy-hand">
      <div className="telepathy-hand-cards">
        {cards.map((card, i) => (
          <span key={i} className={`telepathy-hand-card${i === 0 ? ' telepathy-hand-card-next' : ''}`}>{card}</span>
        ))}
      </div>
      <button
        type="button"
        className="btn btn-primary telepathy-hand-place"
        onClick={onPlace}
        disabled={!canPlace}
      >
        Place
      </button>
    </div>
  );
}
