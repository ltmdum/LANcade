import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QuickFireGame } from '../QuickFireGame';
import { describeRoundTimer } from '../../categoryclashshared/tests/roundTimerSuite';
import type { CategoryClashState } from '@lancade/shared';

// Mock fetch globally to prevent API calls
vi.stubGlobal('fetch', vi.fn());

vi.mock('../../shared/utils/sounds', () => ({
  playOkaySound: vi.fn(),
  playWarningSound: vi.fn(),
  playWinSound: vi.fn(),
  playTickSound: vi.fn(),
  playPopSound: vi.fn(),
  warmupAudio: vi.fn(),
}));

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

import { playWinSound } from '../../shared/utils/sounds';

/**
 * Create a base server state for testing.
 */
function createBaseState(): CategoryClashState {
  return {
    serverTime: Date.now(),
    players: [
      { id: 'player-1', name: 'Alice' },
      { id: 'player-2', name: 'Bob' },
    ],
    settings: {
      categories: ['Animals', 'Food', 'Countries'],
      selectedCategory: 'Animals',
    },
    round: {
      id: 1,
      state: 'idle',
      letter: null,
      category: 'Animals',
      categories: ['Animals'],
      durationMs: null,
      startedAt: null,
      endsAt: null,
      participants: [],
      scoresByPlayer: {},
      wordsByPlayer: [],
      votesSubmittedIds: [],
      resultsByPlayer: null,
      winnerIds: [],
      winnerNames: [],
    },
    game: { id: 'quickfire', name: 'Category Clash: Quick Fire' },
    games: [{ id: 'quickfire', name: 'Category Clash: Quick Fire' }],
  };
}

/**
 * Default props for the game component.
 */
function createDefaultProps(serverState: CategoryClashState) {
  return {
    serverState,
    playerId: 'player-1',
    playerName: 'Alice',
    accessKey: 'KEY123',
    isGameMaster: false,
    isParticipating: true,
    setShowConfig: vi.fn(),
  };
}

describe('QuickFireGame', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('idle state', () => {
    it('renders waiting panel and volume notice when round is idle', () => {
      const state = createBaseState();
      state.round.state = 'idle';

      render(<QuickFireGame {...createDefaultProps(state)} />);

      expect(screen.getByText('Waiting for the game to start...')).toBeInTheDocument();
      expect(screen.getByText('Sound On!')).toBeInTheDocument();
    });
  });

  describe('active state', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('renders the active panel with letter display', () => {
      const state = createBaseState();
      state.round.state = 'active';
      state.round.letter = 'A';
      state.round.durationMs = 60000;
      state.round.startedAt = Date.now();
      state.round.endsAt = Date.now() + 60000;

      render(<QuickFireGame {...createDefaultProps(state)} />);

      expect(screen.getByText('A')).toBeInTheDocument();
    });

    it('renders word submit form during active state', () => {
      const state = createBaseState();
      state.round.state = 'active';
      state.round.letter = 'B';
      state.round.durationMs = 60000;

      render(<QuickFireGame {...createDefaultProps(state)} />);

      expect(screen.getByRole('searchbox')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /submit/i })).toBeInTheDocument();
    });

    it('does not render Game Master controls during active state for other players', () => {
      const state = createBaseState();
      state.round.state = 'active';
      state.round.letter = 'C';
      state.round.durationMs = 60000;

      render(<QuickFireGame {...createDefaultProps(state)} />);

      expect(screen.queryByText(/play again/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/back to menu/i)).not.toBeInTheDocument();
    });

    it('restarts the countdown for the first round of a new game after the previous game ended', () => {
      const state = createBaseState();

      // Game 1, round 1 goes active
      state.round.state = 'active';
      state.round.letter = 'A';
      state.round.durationMs = 60000;
      state.round.startedAt = Date.now();
      state.round.endsAt = Date.now() + 60000;

      const { rerender } = render(<QuickFireGame {...createDefaultProps(state)} />);
      expect(screen.getByText('01:00')).toBeInTheDocument();

      // Game Master ends the game — the engine resets to an empty round
      state.round.state = 'idle';
      state.round.letter = null;
      state.round.durationMs = null;
      state.round.startedAt = null;
      state.round.endsAt = null;

      rerender(<QuickFireGame {...createDefaultProps(state)} />);
      expect(screen.getByText('Waiting for the game to start...')).toBeInTheDocument();

      // New game, first round becomes active again with the same id
      state.round.state = 'active';
      state.round.letter = 'B';
      state.round.durationMs = 60000;
      state.round.startedAt = Date.now();
      state.round.endsAt = Date.now() + 60000;

      rerender(<QuickFireGame {...createDefaultProps(state)} />);

      expect(screen.getByText('01:00')).toBeInTheDocument();
    });

    it('clears the word input when a new round starts after the previous round expired', () => {
      const state = createBaseState();
      state.round.state = 'active';
      state.round.letter = 'A';
      state.round.durationMs = 60000;
      state.round.startedAt = Date.now();
      state.round.endsAt = Date.now() + 60000;

      const props = createDefaultProps(state);
      const { rerender } = render(<QuickFireGame {...props} />);

      const input = screen.getByRole('searchbox');
      fireEvent.change(input, { target: { value: 'antelope' } });
      expect((input as HTMLInputElement).value).toBe('antelope');

      // Timer runs out — the round moves to voting without a submission
      state.round.state = 'voting';
      rerender(<QuickFireGame {...props} />);

      // The next round begins
      state.round.id = 2;
      state.round.state = 'active';
      state.round.letter = 'B';
      state.round.durationMs = 60000;
      state.round.startedAt = Date.now();
      state.round.endsAt = Date.now() + 60000;

      rerender(<QuickFireGame {...props} />);

      const nextInput = screen.getByRole('searchbox');
      expect((nextInput as HTMLInputElement).value).toBe('');
    });
  });

  describe('voting state', () => {
    it('renders voting panel with words anonymously', () => {
      const state = createBaseState();
      state.round.state = 'voting';
      state.round.letter = 'A';
      state.round.wordsByPlayer = [
        {
          playerId: 'player-2',
          playerName: 'Bob',
          words: [{ id: 'word-1', word: 'Apple', category: 'Animals' }],
        },
      ];
      state.round.anonymousWords = [
        { id: 'word-1', word: 'Apple', category: 'Animals' },
      ];

      render(<QuickFireGame {...createDefaultProps(state)} />);

      // The word is visible but the author's name is not
      expect(screen.getByText('Apple')).toBeInTheDocument();
      expect(screen.queryByText('Bob')).not.toBeInTheDocument();
    });

    it('does not show other players names during voting', () => {
      const state = createBaseState();
      state.round.state = 'voting';
      state.round.letter = 'A';
      state.round.wordsByPlayer = [
        {
          playerId: 'player-2',
          playerName: 'Bob',
          words: [{ id: 'word-1', word: 'Apple', category: 'Animals' }],
        },
      ];
      state.round.anonymousWords = [
        { id: 'word-1', word: 'Apple', category: 'Animals' },
      ];

      render(<QuickFireGame {...createDefaultProps(state)} />);

      // The word itself must be visible
      expect(screen.getByText('Apple')).toBeInTheDocument();
      // But Bob's name must not appear anywhere
      expect(screen.queryByText('Bob')).not.toBeInTheDocument();
    });

    it('renders submit votes button', () => {
      const state = createBaseState();
      state.round.state = 'voting';
      state.round.letter = 'A';
      state.round.wordsByPlayer = [];

      render(<QuickFireGame {...createDefaultProps(state)} />);

      expect(screen.getByRole('button', { name: /submit votes/i })).toBeInTheDocument();
    });

    it('does not render Game Master controls during voting state', () => {
      const state = createBaseState();
      state.round.state = 'voting';
      state.round.letter = 'A';

      const props = createDefaultProps(state);
      props.isGameMaster = true;
      props.accessKey = 'game-master-123';

      render(<QuickFireGame {...props} />);

      expect(screen.queryByText(/play again/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/back to menu/i)).not.toBeInTheDocument();
    });
  });

  describe('results state', () => {
    it('renders winner message, final scores and results when player has results', () => {
      const state = createBaseState();
      state.round.state = 'results';
      state.round.letter = 'A';
      state.round.winnerIds = ['player-1'];
      state.round.winnerNames = ['Alice'];
      state.round.resultsByPlayer = {
        'player-1': {
          name: 'Alice',
          totalSubmitted: 2,
          rejected: 0,
          votedOut: 0,
          finalScore: 2,
          words: [
            {
              word: 'Apple',
              category: 'Animals',
              status: 'accepted',
              blockedByName: null,
              downvotedByNames: [],
            },
          ],
        },
        'player-2': {
          name: 'Bob',
          totalSubmitted: 1,
          rejected: 0,
          votedOut: 0,
          finalScore: 1,
          words: [],
        },
      };

      render(<QuickFireGame {...createDefaultProps(state)} />);

      expect(screen.getByText('You won! 🎉')).toBeInTheDocument();
      expect(screen.getByText('Apple')).toBeInTheDocument();
      expect(screen.getByText('Final Scores')).toBeInTheDocument();
    });

    it('renders tie winner message when winner names contain multiple players', () => {
      const state = createBaseState();
      state.round.state = 'results';
      state.round.letter = 'A';
      state.round.winnerIds = ['player-1', 'player-2'];
      state.round.winnerNames = ['Alice', 'Bob'];
      state.round.resultsByPlayer = {
        'player-1': {
          name: 'Alice',
          totalSubmitted: 1,
          rejected: 0,
          votedOut: 0,
          finalScore: 1,
          words: [],
        },
        'player-2': {
          name: 'Bob',
          totalSubmitted: 1,
          rejected: 0,
          votedOut: 0,
          finalScore: 1,
          words: [],
        },
      };

      render(<QuickFireGame {...createDefaultProps(state)} />);

      expect(screen.getByText('You and Bob won! 🎉')).toBeInTheDocument();
    });

    it('renders "no results" message when nobody submitted words', () => {
      const state = createBaseState();
      state.round.state = 'results';
      state.round.letter = 'A';
      state.round.resultsByPlayer = {};

      render(<QuickFireGame {...createDefaultProps(state)} />);

      expect(screen.getByText(/no results/i)).toBeInTheDocument();
      expect(screen.getByText(/nobody submitted any words/i)).toBeInTheDocument();
    });

    it('renders Game Master controls in results state for Game Master', () => {
      const state = createBaseState();
      state.round.state = 'results';
      state.round.letter = 'A';
      state.round.durationMs = 60000;
      state.round.resultsByPlayer = {
        'player-1': {
          name: 'Alice',
          totalSubmitted: 1,
          rejected: 0,
          votedOut: 0,
          finalScore: 1,
          words: [],
        },
      };

      const props = createDefaultProps(state);
      props.isGameMaster = true;
      props.accessKey = 'game-master-123';

      render(<QuickFireGame {...props} />);

      expect(screen.getByRole('button', { name: /play again/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /back to menu/i })).toBeInTheDocument();
    });

    it('renders Game Master controls even when no results exist', () => {
      const state = createBaseState();
      state.round.state = 'results';
      state.round.letter = 'A';
      state.round.durationMs = 60000;
      state.round.resultsByPlayer = {};

      const props = createDefaultProps(state);
      props.isGameMaster = true;
      props.accessKey = 'game-master-123';

      render(<QuickFireGame {...props} />);

      expect(screen.getByText(/no results/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /play again/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /back to menu/i })).toBeInTheDocument();
    });

    it('non-participating Game Master sees controls in results state', () => {
      const state = createBaseState();
      state.round.state = 'results';
      state.round.letter = 'A';
      state.round.durationMs = 60000;
      state.round.resultsByPlayer = {};

      const props = createDefaultProps(state);
      props.playerId = '';
      props.playerName = '';
      props.isGameMaster = true;
      props.isParticipating = false;
      props.accessKey = 'game-master-123';

      render(<QuickFireGame {...props} />);

      expect(screen.getByRole('button', { name: /play again/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /back to menu/i })).toBeInTheDocument();
    });

    it('non-participating Game Master sees active panel without word input', () => {
      const state = createBaseState();
      state.round.state = 'active';
      state.round.letter = 'A';
      state.round.durationMs = 60000;

      const props = createDefaultProps(state);
      props.playerId = '';
      props.playerName = '';
      props.isGameMaster = true;
      props.isParticipating = false;
      props.accessKey = 'game-master-123';

      render(<QuickFireGame {...props} />);

      // Letter is shown but the word submit form is hidden for non-participating Game Master
      expect(screen.getByText('A')).toBeInTheDocument();
      expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    });

    it('Game Master with stale playerId sees active panel without word input', () => {
      const state = createBaseState();
      state.round.state = 'active';
      state.round.letter = 'A';
      state.round.durationMs = 60000;

      const props = createDefaultProps(state);
      props.playerId = 'stale-id';
      props.playerName = 'Stale';
      props.isGameMaster = true;
      props.isParticipating = false;
      props.accessKey = 'game-master-123';

      render(<QuickFireGame {...props} />);

      expect(screen.getByText('A')).toBeInTheDocument();
      expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    });

    it('Game Master with stale playerId sees controls in results state', () => {
      const state = createBaseState();
      state.round.state = 'results';
      state.round.letter = 'A';
      state.round.durationMs = 60000;
      state.round.resultsByPlayer = {};

      const props = createDefaultProps(state);
      props.playerId = 'stale-id';
      props.playerName = 'Stale';
      props.isGameMaster = true;
      props.isParticipating = false;
      props.accessKey = 'game-master-123';

      render(<QuickFireGame {...props} />);

      expect(screen.getByRole('button', { name: /play again/i })).toBeInTheDocument();
    });

    it('does not render Game Master controls for other players in results state', () => {
      const state = createBaseState();
      state.round.state = 'results';
      state.round.letter = 'A';
      state.round.resultsByPlayer = {};

      render(<QuickFireGame {...createDefaultProps(state)} />);

      expect(screen.queryByRole('button', { name: /play again/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /back to menu/i })).not.toBeInTheDocument();
    });
  });

  describe('win celebration', () => {
    it('plays the win celebration when the round transitions to results', () => {
      const state = createBaseState();
      state.round.state = 'active';
      state.round.letter = 'A';
      state.round.durationMs = 60000;
      state.round.startedAt = Date.now();
      state.round.endsAt = Date.now() + 60000;

      const { rerender } = render(<QuickFireGame {...createDefaultProps(state)} />);

      state.round.state = 'results';
      state.round.winnerIds = ['player-1'];
      state.round.winnerNames = ['Alice'];

      rerender(<QuickFireGame {...createDefaultProps(state)} />);

      expect(playWinSound).toHaveBeenCalledTimes(1);
    });

    it('does not replay the win celebration when the game view remounts while results are showing', () => {
      const state = createBaseState();
      state.round.state = 'results';
      state.round.winnerIds = ['player-1'];
      state.round.winnerNames = ['Alice'];

      const props = createDefaultProps(state);
      const { unmount } = render(<QuickFireGame {...props} />);
      unmount();
      render(<QuickFireGame {...props} />);

      expect(playWinSound).not.toHaveBeenCalled();
    });
  });

  describeRoundTimer({
    createActiveState: () => {
      const state = createBaseState();
      state.round.state = 'active';
      state.round.letter = 'A';
      return state;
    },
    renderGame: (state) => <QuickFireGame {...createDefaultProps(state)} />,
  });
});
