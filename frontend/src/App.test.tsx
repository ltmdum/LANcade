import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { CONNECTION_LOSS_GRACE_MS } from './shared/hooks/useSustainedConnectionLoss';
import App from './App';
import type { GamePluginConfig } from './plugins/types';

// Mock useServerState to control server state in tests
const mockUseServerState = vi.fn();
vi.mock('./shared/hooks/useServerState', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./shared/hooks/useServerState')>()),
  useServerState: (...args: unknown[]) => mockUseServerState(...args),
}));

// Mock the game plugin registry
const mockRender = vi.fn(
  (props: { isAdmin?: boolean; setShowConfig: (show: boolean) => void }) => (
    <div data-testid="game-view">
      Game rendered
      {props.isAdmin && (
        <button type="button" onClick={() => props.setShowConfig(true)}>
          Back to Menu
        </button>
      )}
    </div>
  )
);
let mockPhase = 'active';
const baseConfig: GamePluginConfig = {
  id: 'testgame',
  name: 'Test Game',
  slogan: '',
  description: '',
  instructions: [],
  roundControlTitle: 'Round',
  joinPanelTitle: 'Join',
};
const mockPlugin = {
  config: { ...baseConfig },
  canRender: () => true,
  getPhase: () => mockPhase,
  getHeaderCategory: () => 'Category',
  render: mockRender,
};
vi.mock('./plugins', () => ({
  gamePluginRegistry: {
    getConfig: () => mockPlugin.config,
    findPluginForState: () => mockPlugin,
    getPlugin: () => mockPlugin,
    getAllConfigs: () => [mockPlugin.config],
  },
}));

/**
 * Create a finished-phase server state for testing.
 */
function createFinishedServerState() {
  return {
    serverTime: Date.now(),
    players: [
      { id: 'player-1', name: 'Alice' },
    ],
    settings: {
      categories: [],
      selectedCategory: '',
    },
    game: { id: 'testgame', name: 'Test Game' },
    games: [{ id: 'testgame', name: 'Test Game' }],
    match: { state: 'finished', winnerId: 'player-1' },
  };
}

/**
 * Set the window location pathname for the duration of a test.
 * @param pathname Pathname value to apply.
 */
function setPathname(pathname: string) {
  Object.defineProperty(window, 'location', {
    value: { ...window.location, pathname },
    writable: true,
  });
}

describe('App', () => {
  let originalPathname: string;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPhase = 'active';
    mockPlugin.config = { ...baseConfig };
    originalPathname = window.location.pathname;
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setPathname(originalPathname);
  });

  it('calls plugin render for admin whose playerId is in serverState.players', () => {
    // /admin/<key> path means admin mode. With a known playerId stored,
    // the admin is participating and the game view renders.
    setPathname('/admin/ABCDEFGH');
    localStorage.setItem('playerId', 'player-1');

    mockUseServerState.mockReturnValue({
      serverState: createFinishedServerState(),
      connection: 'Connected',
    });

    render(<App />);

    expect(mockRender).toHaveBeenCalled();
    expect(screen.getByTestId('game-view')).toBeInTheDocument();
  });

  it('calls plugin render for spectator-admin (adminIsPlaying = false)', () => {
    // Admin who has opted out of playing should still see the game view
    // even without a known playerId — canSeeGame is true for non-playing admin.
    setPathname('/admin/ABCDEFGH');
    localStorage.setItem('adminIsPlaying', 'false');

    mockUseServerState.mockReturnValue({
      serverState: createFinishedServerState(),
      connection: 'Connected',
    });

    render(<App />);

    expect(mockRender).toHaveBeenCalled();
    expect(screen.getByTestId('game-view')).toBeInTheDocument();
  });

  it('does not render game view for unauthenticated non-player', () => {
    // No /admin/<key> or /p/<key> path — access.mode is 'none'.
    setPathname('/');

    mockUseServerState.mockReturnValue({
      serverState: createFinishedServerState(),
      connection: 'Connected',
    });

    render(<App />);

    expect(mockRender).not.toHaveBeenCalled();
    expect(screen.queryByTestId('game-view')).not.toBeInTheDocument();
  });

  it('shows the 3-2-1-GO countdown while a round start is pending', () => {
    setPathname('/admin/ABCDEFGH');
    localStorage.setItem('playerId', 'player-1');
    mockUseServerState.mockReturnValue({
      serverState: {
        ...createFinishedServerState(),
        pendingStart: { startedAt: Date.now(), startsAt: Date.now() + 3000 },
      },
      connection: 'Connected',
    });

    render(<App />);

    const overlay = document.querySelector('.start-countdown-overlay');
    expect(overlay).not.toBeNull();
    expect(overlay?.textContent).toBe('3');
  });

  it('does not show the countdown without a pending start', () => {
    setPathname('/admin/ABCDEFGH');
    localStorage.setItem('playerId', 'player-1');
    mockPhase = 'active';
    mockUseServerState.mockReturnValue({
      serverState: createFinishedServerState(),
      connection: 'Connected',
    });

    render(<App />);

    expect(document.querySelector('.start-countdown-overlay')).toBeNull();
  });

  it('plays the countdown when entering a configured phase mid-session', () => {
    setPathname('/admin/ABCDEFGH');
    localStorage.setItem('playerId', 'player-1');
    mockPlugin.config = { ...baseConfig, countdownPhases: ['playing'] };
    mockPhase = 'round_complete';
    mockUseServerState.mockReturnValue({
      serverState: createFinishedServerState(),
      connection: 'Connected',
    });

    const { rerender } = render(<App />);
    expect(document.querySelector('.start-countdown-overlay')).toBeNull();

    mockPhase = 'playing';
    mockUseServerState.mockReturnValue({
      serverState: createFinishedServerState(),
      connection: 'Connected',
    });
    rerender(<App />);

    const overlay = document.querySelector('.start-countdown-overlay');
    expect(overlay).not.toBeNull();
    expect(overlay?.textContent).toBe('3');
  });

  it('does not replay the countdown when a round starts after an admin start', () => {
    setPathname('/admin/ABCDEFGH');
    localStorage.setItem('playerId', 'player-1');
    mockPlugin.config = { ...baseConfig, countdownPhases: ['playing'] };
    mockPhase = 'idle';
    mockUseServerState.mockReturnValue({
      serverState: {
        ...createFinishedServerState(),
        pendingStart: { startedAt: Date.now(), startsAt: Date.now() + 3000 },
      },
      connection: 'Connected',
    });

    const { rerender } = render(<App />);
    expect(document.querySelector('.start-countdown-overlay')).not.toBeNull();

    mockPhase = 'playing';
    mockUseServerState.mockReturnValue({
      serverState: createFinishedServerState(),
      connection: 'Connected',
    });
    rerender(<App />);

    // The pending-start overlay ends with the round; no fresh countdown.
    expect(document.querySelector('.start-countdown-overlay')).toBeNull();
  });

  it.each(['results', 'finished'])('shows the app download links when the medal tally is displayed (%s phase)', (phase) => {
    setPathname('/p/ABCDEFGH');
    mockPhase = phase;
    mockUseServerState.mockReturnValue({
      serverState: createFinishedServerState(),
      connection: 'Connected',
    });

    render(<App />);
    expect(screen.getByText(/Enjoying the games/i)).toBeDefined();
  });

  it('does not show the app download links during an active game phase', () => {
    setPathname('/p/ABCDEFGH');
    mockPhase = 'playing';
    mockUseServerState.mockReturnValue({
      serverState: createFinishedServerState(),
      connection: 'Connected',
    });

    render(<App />);
    expect(screen.queryByText(/Enjoying the games/i)).toBeNull();
  });

  describe('connection lost banner', () => {
    const BANNER = 'Lost connection to the host. Reconnecting...';

    /**
     * Render App mid-game with the given access path and connection status.
     * @param pathname Invite path (player or admin).
     * @param connection Connection status from the server state hook.
     */
    function renderMidGame(pathname: string, connection: string) {
      setPathname(pathname);
      localStorage.setItem('playerId', 'player-1');
      mockPhase = 'playing';
      mockUseServerState.mockReturnValue({ serverState: createFinishedServerState(), connection });
      return render(<App />);
    }

    it('shows a banner above the game when a player loses the connection mid-game', () => {
      renderMidGame('/p/ABCDEFGH', 'Connection lost. Reconnecting...');

      expect(screen.getByRole('alert')).toHaveTextContent(BANNER);
      expect(screen.getByTestId('game-view')).toBeInTheDocument();
    });

    it('shows the banner to the host as well', () => {
      renderMidGame('/admin/ABCDEFGH', 'Connection lost. Reconnecting...');

      expect(screen.getByRole('alert')).toHaveTextContent(BANNER);
    });

    it('does not show the banner while connected', () => {
      renderMidGame('/p/ABCDEFGH', 'Connected');

      expect(screen.queryByText(BANNER)).toBeNull();
    });

    it('removes the banner once the connection comes back', () => {
      const { rerender } = renderMidGame('/p/ABCDEFGH', 'Connection lost. Reconnecting...');

      mockUseServerState.mockReturnValue({ serverState: createFinishedServerState(), connection: 'Connected' });
      rerender(<App />);

      expect(screen.queryByText(BANNER)).toBeNull();
    });

    it('does not show the banner when the first connection attempt fails', () => {
      setPathname('/p/ABCDEFGH');
      mockUseServerState.mockReturnValue({ serverState: null, connection: 'Unable to connect.' });

      render(<App />);

      expect(screen.queryByText(BANNER)).toBeNull();
    });
  });

  describe('after the connection to the server is lost', () => {
    const LOST = 'Connection lost. Reconnecting...';

    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    /**
     * Render App for a player in the given phase with the given connection status.
     * @param phase Plugin phase to report.
     * @param connection Connection status from the server state hook.
     */
    function renderPlayer(phase: string, connection: string) {
      setPathname('/p/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockPhase = phase;
      mockUseServerState.mockReturnValue({ serverState: createFinishedServerState(), connection });
      return render(<App />);
    }

    /**
     * Move fake time forward, flushing React updates.
     * @param ms Milliseconds to advance.
     */
    function advance(ms: number) {
      act(() => {
        vi.advanceTimersByTime(ms);
      });
    }

    it.each(['finished', 'results', 'idle'])(
      'shows only the app download links once the connection has stayed lost between games (%s phase)',
      (phase) => {
        renderPlayer(phase, LOST);
        expect(screen.queryByText('Did you enjoy the games?')).toBeNull();

        advance(CONNECTION_LOSS_GRACE_MS);

        expect(screen.getByRole('heading', { name: 'Did you enjoy the games?' })).toBeInTheDocument();
        expect(screen.queryByText(/Enjoying the games/i)).toBeNull();
        expect(screen.queryByTestId('game-view')).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Test Game' })).toBeNull();
        expect(screen.queryByLabelText('How to play Test Game')).toBeNull();
      }
    );

    it('waits out the grace period before showing the ad', () => {
      renderPlayer('finished', LOST);

      advance(CONNECTION_LOSS_GRACE_MS - 1);

      expect(screen.queryByText('Did you enjoy the games?')).toBeNull();
      expect(screen.getByTestId('game-view')).toBeInTheDocument();
    });

    it('never shows the ad while a game is in progress', () => {
      renderPlayer('playing', LOST);

      advance(CONNECTION_LOSS_GRACE_MS * 10);

      expect(screen.queryByText('Did you enjoy the games?')).toBeNull();
      expect(screen.getByTestId('game-view')).toBeInTheDocument();
    });

    it('does not show the ad when the connection recovers within the grace period', () => {
      const { rerender } = renderPlayer('finished', LOST);
      advance(CONNECTION_LOSS_GRACE_MS / 2);

      mockUseServerState.mockReturnValue({ serverState: createFinishedServerState(), connection: 'Connected' });
      rerender(<App />);
      advance(CONNECTION_LOSS_GRACE_MS);

      expect(screen.queryByText('Did you enjoy the games?')).toBeNull();
      expect(screen.getByTestId('game-view')).toBeInTheDocument();
    });

    it('restores the game when the connection comes back after the ad is shown', () => {
      const { rerender } = renderPlayer('finished', LOST);
      advance(CONNECTION_LOSS_GRACE_MS);

      mockUseServerState.mockReturnValue({ serverState: createFinishedServerState(), connection: 'Connected' });
      rerender(<App />);

      expect(screen.getByTestId('game-view')).toBeInTheDocument();
      expect(screen.queryByText('Did you enjoy the games?')).toBeNull();
    });

    it('keeps the admin console visible to the host', () => {
      setPathname('/admin/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockPhase = 'finished';
      mockUseServerState.mockReturnValue({ serverState: createFinishedServerState(), connection: LOST });
      render(<App />);

      advance(CONNECTION_LOSS_GRACE_MS);

      expect(screen.queryByText('Did you enjoy the games?')).toBeNull();
      expect(screen.getByText('Admin Console')).toBeInTheDocument();
    });

    it('does not show the ad when the first connection attempt fails', () => {
      setPathname('/p/ABCDEFGH');
      mockUseServerState.mockReturnValue({ serverState: null, connection: 'Unable to connect.' });
      render(<App />);

      advance(CONNECTION_LOSS_GRACE_MS);

      expect(screen.queryByText('Did you enjoy the games?')).toBeNull();
      expect(screen.getByText('Unable to connect.')).toBeInTheDocument();
    });
  });

  it('recreates a fresh instance of the same game when going back to the menu after finishing', async () => {
    setPathname('/admin/ABCDEFGH');
    localStorage.setItem('playerId', 'player-1');

    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    vi.stubGlobal('fetch', fetchMock);

    // Mount during an active phase so the config auto-closes and the game view shows.
    mockPhase = 'active';
    mockUseServerState.mockReturnValue({
      serverState: createFinishedServerState(),
      connection: 'Connected',
    });
    const { rerender } = render(<App />);

    // The game finishes and the admin returns to the menu.
    mockPhase = 'finished';
    mockUseServerState.mockReturnValue({
      serverState: { ...createFinishedServerState() },
      connection: 'Connected',
    });
    rerender(<App />);

    fireEvent.click(screen.getByRole('button', { name: /back to menu/i }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/game',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ gameId: 'testgame', key: 'ABCDEFGH' }),
        })
      )
    );
  });

  it('does not wipe the game when going back to the menu before it has finished', async () => {
    setPathname('/admin/ABCDEFGH');
    localStorage.setItem('playerId', 'player-1');
    mockPhase = 'active';
    mockUseServerState.mockReturnValue({
      serverState: createFinishedServerState(),
      connection: 'Connected',
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /back to menu/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/admin/game',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ gameId: 'testgame', key: 'ABCDEFGH' }),
      })
    );
  });
});
