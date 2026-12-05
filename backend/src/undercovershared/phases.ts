/** Result of a word/command submission attempt. */
export interface SubmitWordResult {
  ok: boolean;
  reason?: string;
  role?: 'undercover' | 'civilian';
}

/** Structural slice of a match that the reveal phase operates on. */
export interface RevealSlice {
  participants: string[];
  undercoverPlayerId: string | null;
  revealedPlayerIds: Set<string>;
  readyPlayerIds: Set<string>;
}

/**
 * Handle the REVEAL action during the reveal phase.
 * @param slice Match slice holding the reveal state.
 * @param playerId Player identifier.
 * @returns Result with the player's role.
 */
export function handleRevealAction(
  slice: RevealSlice,
  playerId: string
): SubmitWordResult {
  if (slice.revealedPlayerIds.has(playerId)) {
    return { ok: false, reason: 'already_revealed' };
  }
  slice.revealedPlayerIds.add(playerId);
  const isUndercover = playerId === slice.undercoverPlayerId;
  return { ok: true, role: isUndercover ? 'undercover' : 'civilian' };
}

/**
 * Handle the READY action during the reveal phase.
 * Calls onAllReady when every participant has readied.
 * @param slice Match slice holding the reveal state.
 * @param playerId Player identifier.
 * @param onAllReady Callback invoked once all players are ready.
 * @returns Result of the ready action.
 */
export function handleReadyAction(
  slice: RevealSlice,
  playerId: string,
  onAllReady: () => void
): SubmitWordResult {
  if (!slice.revealedPlayerIds.has(playerId)) {
    return { ok: false, reason: 'must_reveal_first' };
  }
  if (slice.readyPlayerIds.has(playerId)) {
    return { ok: false, reason: 'already_acted' };
  }
  slice.readyPlayerIds.add(playerId);

  const allReady = slice.participants.every(pid => slice.readyPlayerIds.has(pid));
  if (allReady) {
    onAllReady();
  }
  return { ok: true };
}

/** Finish reason for a round that ended because a player was ejected mid-round. */
export const PLAYER_EJECTED = 'player_ejected';

/** Structural slice of a match that tells who an Undercover game is waiting on. */
export interface WaitingOnSlice {
  state: 'idle' | 'reveal' | 'submitting' | 'voting' | 'guessing' | 'finished';
  participants: string[];
  readyPlayerIds: Set<string>;
  votedPlayerIds: Set<string>;
  undercoverPlayerId: string | null;
}

/**
 * Who an Undercover game can't move on without: participants not yet ready
 * in the reveal, those still to give a clue, those still to vote, and the
 * agent while they guess.
 * @param slice Match slice holding the phase state.
 * @param waitingOnClues Who still has to give a clue, which each game decides.
 * @returns Player identifiers, empty outside a round.
 */
export function getUndercoverWaitingOn(slice: WaitingOnSlice, waitingOnClues: () => string[]): string[] {
  switch (slice.state) {
    case 'reveal':
      return slice.participants.filter((id) => !slice.readyPlayerIds.has(id));
    case 'submitting':
      return waitingOnClues();
    case 'voting':
      return slice.participants.filter((id) => !slice.votedPlayerIds.has(id));
    case 'guessing':
      return slice.undercoverPlayerId ? [slice.undercoverPlayerId] : [];
    default:
      return [];
  }
}

/** Structural slice of a match that a round ending early changes. */
export interface EndRoundSlice {
  state: 'idle' | 'reveal' | 'submitting' | 'voting' | 'guessing' | 'finished';
  finishReason: string | null;
}

/**
 * End a round early because a player was ejected: the match goes between
 * rounds, and the caller awards no points for it.
 * @param slice Match slice to change.
 * @returns True if a round was being played and has now ended.
 */
export function endRoundForEjection(slice: EndRoundSlice): boolean {
  if (slice.state === 'idle' || slice.state === 'finished') return false;
  slice.state = 'idle';
  slice.finishReason = PLAYER_EJECTED;
  return true;
}
