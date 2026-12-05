import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { CONNECTION_LOSS_GRACE_MS } from './shared/hooks/useSustainedConnectionLoss';
import App from './App';
import type { GamePluginConfig } from './plugins/types';
import type { LifecycleStage } from '@lancade/shared';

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
let mockStage: LifecycleStage = 'playing';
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
 * Create a server state for testing, in the current mock lifecycle stage.
 * @param stage Lifecycle stage the server reports.
 */
function createServerState(stage: LifecycleStage = mockStage) {
  return {
    lifecycleStage: stage,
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
    waitingPlayers: [] as { id: string; name: string }[],
  };
}

/**
 * Set the window location pathname for the duration of a test.
 * @param pathname Pathname value to apply.
 */
function setPathname(pathname: string) {
  Object.defineProperty(window, 'location', {
    value: { ...window.location, pathname, search: '' },
    writable: true,
  });
}

describe('App', () => {
  let originalPathname: string;

  beforeEach(() => {
    vi.clearAllMocks();
    mockStage = 'playing';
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
      serverState: createServerState(),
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
      serverState: createServerState(),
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
      serverState: createServerState(),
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
        ...createServerState(),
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
    mockStage = 'playing';
    mockUseServerState.mockReturnValue({
      serverState: createServerState(),
      connection: 'Connected',
    });

    render(<App />);

    expect(document.querySelector('.start-countdown-overlay')).toBeNull();
  });

  it('plays the countdown when the next round starts from Between rounds', () => {
    setPathname('/admin/ABCDEFGH');
    localStorage.setItem('playerId', 'player-1');
    mockPlugin.config = { ...baseConfig, countdownBetweenRounds: true };
    mockStage = 'between-rounds';
    mockUseServerState.mockReturnValue({
      serverState: createServerState(),
      connection: 'Connected',
    });

    const { rerender } = render(<App />);
    expect(document.querySelector('.start-countdown-overlay')).toBeNull();

    mockStage = 'playing';
    mockUseServerState.mockReturnValue({
      serverState: createServerState(),
      connection: 'Connected',
    });
    rerender(<App />);

    const overlay = document.querySelector('.start-countdown-overlay');
    expect(overlay).not.toBeNull();
    expect(overlay?.textContent).toBe('3');
  });

  describe('who sees the countdown', () => {
    /**
     * Render App while a round start is pending.
     * @param pathname Invite path (player or admin).
     */
    function renderPendingStart(pathname: string) {
      setPathname(pathname);
      mockStage = 'lobby';
      mockUseServerState.mockReturnValue({
        serverState: {
          ...createServerState(),
          pendingStart: { startedAt: Date.now(), startsAt: Date.now() + 3000 },
        },
        connection: 'Connected',
      });
      return render(<App />);
    }

    it('shows the countdown to a player in the round', () => {
      localStorage.setItem('playerId', 'player-1');
      renderPendingStart('/p/ABCDEFGH');

      expect(document.querySelector('.start-countdown-overlay')).not.toBeNull();
    });

    it('does not show the countdown to someone who has not joined', () => {
      renderPendingStart('/p/ABCDEFGH');

      expect(document.querySelector('.start-countdown-overlay')).toBeNull();
    });

    it('does not show the countdown to an admin who is only watching', () => {
      localStorage.setItem('adminIsPlaying', 'false');
      renderPendingStart('/admin/ABCDEFGH');

      expect(document.querySelector('.start-countdown-overlay')).toBeNull();
    });

    it('does not play the between-rounds countdown for someone who has not joined', () => {
      setPathname('/p/ABCDEFGH');
      mockPlugin.config = { ...baseConfig, countdownBetweenRounds: true };
      mockStage = 'between-rounds';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      const { rerender } = render(<App />);

      mockStage = 'playing';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      rerender(<App />);

      expect(document.querySelector('.start-countdown-overlay')).toBeNull();
    });
  });

  it('does not replay the countdown when a round starts after an admin start', () => {
    setPathname('/admin/ABCDEFGH');
    localStorage.setItem('playerId', 'player-1');
    mockPlugin.config = { ...baseConfig, countdownBetweenRounds: true };
    mockStage = 'lobby';
    mockUseServerState.mockReturnValue({
      serverState: {
        ...createServerState(),
        pendingStart: { startedAt: Date.now(), startsAt: Date.now() + 3000 },
      },
      connection: 'Connected',
    });

    const { rerender } = render(<App />);
    expect(document.querySelector('.start-countdown-overlay')).not.toBeNull();

    mockStage = 'playing';
    mockUseServerState.mockReturnValue({
      serverState: createServerState(),
      connection: 'Connected',
    });
    rerender(<App />);

    // The pending-start overlay ends with the round; no fresh countdown.
    expect(document.querySelector('.start-countdown-overlay')).toBeNull();
  });

  it('shows the app download links once the game is complete', () => {
    setPathname('/p/ABCDEFGH');
    mockStage = 'complete';
    mockUseServerState.mockReturnValue({
      serverState: createServerState(),
      connection: 'Connected',
    });

    render(<App />);
    expect(screen.getByText(/Enjoying the games/i)).toBeDefined();
  });

  it('does not show the app download links while a game is being played', () => {
    setPathname('/p/ABCDEFGH');
    mockStage = 'playing';
    mockUseServerState.mockReturnValue({
      serverState: createServerState(),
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
      mockStage = 'playing';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection });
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

      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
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
     * Render App for a player in the given stage with the given connection status.
     * @param stage Lifecycle stage the server reports.
     * @param connection Connection status from the server state hook.
     */
    function renderPlayer(stage: LifecycleStage, connection: string) {
      setPathname('/p/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockStage = stage;
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection });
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

    it.each<LifecycleStage>(['complete', 'lobby'])(
      'shows only the app download links once the connection has stayed lost between games (%s)',
      (stage) => {
        renderPlayer(stage, LOST);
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
      renderPlayer('complete', LOST);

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
      const { rerender } = renderPlayer('complete', LOST);
      advance(CONNECTION_LOSS_GRACE_MS / 2);

      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      rerender(<App />);
      advance(CONNECTION_LOSS_GRACE_MS);

      expect(screen.queryByText('Did you enjoy the games?')).toBeNull();
      expect(screen.getByTestId('game-view')).toBeInTheDocument();
    });

    it('restores the game when the connection comes back after the ad is shown', () => {
      const { rerender } = renderPlayer('complete', LOST);
      advance(CONNECTION_LOSS_GRACE_MS);

      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      rerender(<App />);

      expect(screen.getByTestId('game-view')).toBeInTheDocument();
      expect(screen.queryByText('Did you enjoy the games?')).toBeNull();
    });

    it('keeps the admin console visible to the host', () => {
      setPathname('/admin/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockStage = 'complete';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: LOST });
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

  it('recreates a fresh instance of the same game when going back to the menu once it is complete', async () => {
    setPathname('/admin/ABCDEFGH');
    localStorage.setItem('playerId', 'player-1');

    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    vi.stubGlobal('fetch', fetchMock);

    // Mount while playing so the config auto-closes and the game view shows.
    mockStage = 'playing';
    mockUseServerState.mockReturnValue({
      serverState: createServerState(),
      connection: 'Connected',
    });
    const { rerender } = render(<App />);

    // The game completes and the admin returns to the menu.
    mockStage = 'complete';
    mockUseServerState.mockReturnValue({
      serverState: { ...createServerState() },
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

  it('does not wipe the game when going back to the menu before it is complete', async () => {
    setPathname('/admin/ABCDEFGH');
    localStorage.setItem('playerId', 'player-1');
    mockStage = 'playing';
    mockUseServerState.mockReturnValue({
      serverState: createServerState(),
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

  describe('by lifecycle stage', () => {
    /**
     * Render App in the given stage.
     * @param pathname Invite path (player or admin).
     * @param stage Lifecycle stage the server reports.
     */
    function renderInStage(pathname: string, stage: LifecycleStage) {
      setPathname(pathname);
      localStorage.setItem('playerId', 'player-1');
      mockStage = stage;
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      return render(<App />);
    }

    /**
     * Move the rendered App to a new stage.
     * @param rerender The render result's rerender function.
     * @param stage Lifecycle stage the server now reports.
     * @param extra Extra server state fields.
     */
    function moveToStage(rerender: (ui: React.ReactElement) => void, stage: LifecycleStage, extra = {}) {
      mockStage = stage;
      mockUseServerState.mockReturnValue({ serverState: { ...createServerState(), ...extra }, connection: 'Connected' });
      rerender(<App />);
    }

    it.each<LifecycleStage>(['playing', 'between-rounds', 'complete'])(
      'shows the compact game header while the game is %s',
      (stage) => {
        renderInStage('/p/ABCDEFGH', stage);

        expect(screen.getByRole('heading', { name: 'Category' })).toBeInTheDocument();
      }
    );

    it('shows the full game title in the lobby', () => {
      renderInStage('/p/ABCDEFGH', 'lobby');

      expect(screen.getByRole('heading', { name: 'Test Game' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Category' })).toBeNull();
    });

    it.each<LifecycleStage>(['playing', 'between-rounds'])('shows End Game to the admin while the game is %s', (stage) => {
      renderInStage('/admin/ABCDEFGH', stage);

      expect(screen.getByRole('button', { name: 'End Game' })).toBeInTheDocument();
    });

    it('shows End Game to an admin who is not playing', () => {
      localStorage.setItem('adminIsPlaying', 'false');
      setPathname('/admin/ABCDEFGH');
      mockStage = 'playing';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      render(<App />);

      expect(screen.getByRole('button', { name: 'End Game' })).toBeInTheDocument();
    });

    it('shows End Game to an admin with Play on who has not joined', () => {
      setPathname('/admin/ABCDEFGH');
      mockStage = 'playing';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      render(<App />);

      expect(screen.getByRole('button', { name: 'End Game' })).toBeInTheDocument();
    });

    it('shows an admin with Play on who has not joined the game as a spectator, without a banner', () => {
      setPathname('/admin/ABCDEFGH');
      mockStage = 'playing';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      render(<App />);

      expect(screen.getByTestId('game-view')).toBeInTheDocument();
      expect(mockRender).toHaveBeenLastCalledWith(expect.objectContaining({ isParticipating: false }));
      expect(screen.queryByRole('status')).toBeNull();
    });

    it('hides End Game once the game is complete', () => {
      const { rerender } = renderInStage('/admin/ABCDEFGH', 'playing');

      moveToStage(rerender, 'complete');

      expect(screen.queryByRole('button', { name: 'End Game' })).toBeNull();
    });

    it('shows the medal tally under a complete game that awards medals', () => {
      mockPlugin.config = { ...baseConfig, olympics: true };
      const { rerender } = renderInStage('/p/ABCDEFGH', 'playing');

      moveToStage(rerender, 'complete', { olympics: { Alice: { gold: 1, silver: 0, bronze: 0, total: 1 } } });

      expect(screen.getByText('Medal Tally')).toBeInTheDocument();
    });

    it('does not show the medal tally under a complete game that awards no medals', () => {
      mockPlugin.config = { ...baseConfig, olympics: false };
      const { rerender } = renderInStage('/p/ABCDEFGH', 'playing');

      moveToStage(rerender, 'complete', { olympics: { Alice: { gold: 1, silver: 0, bronze: 0, total: 1 } } });

      expect(screen.queryByText('Medal Tally')).toBeNull();
    });
  });

  describe('waiting players', () => {
    const WAITING_MESSAGE = "You'll join at the start of the next round.";

    /**
     * Render App during a round in which Bob (player-2) is waiting to join.
     * @param pathname Invite path (player or admin).
     * @param playerId Id of the person viewing; Bob by default.
     */
    function renderWaiting(pathname = '/p/ABCDEFGH', playerId = 'player-2') {
      setPathname(pathname);
      localStorage.setItem('playerId', playerId);
      mockStage = 'playing';
      mockUseServerState.mockReturnValue({
        serverState: { ...createServerState(), waitingPlayers: [{ id: 'player-2', name: 'Bob' }] },
        connection: 'Connected',
      });
      return render(<App />);
    }

    it('shows a waiting player the game as a spectator, with a banner', () => {
      renderWaiting();

      expect(screen.getByText(WAITING_MESSAGE)).toBeInTheDocument();
      expect(screen.getByTestId('game-view')).toBeInTheDocument();
      expect(mockRender).toHaveBeenLastCalledWith(expect.objectContaining({ isParticipating: false }));
    });

    it('does not show a waiting player the Join form', () => {
      renderWaiting();

      expect(screen.queryByLabelText('Your Name')).toBeNull();
    });

    it('stops showing the banner once the waiting player has joined', () => {
      const { rerender } = renderWaiting();

      mockStage = 'between-rounds';
      mockUseServerState.mockReturnValue({
        serverState: {
          ...createServerState(),
          players: [{ id: 'player-1', name: 'Alice' }, { id: 'player-2', name: 'Bob' }],
        },
        connection: 'Connected',
      });
      rerender(<App />);

      expect(screen.queryByText(WAITING_MESSAGE)).toBeNull();
      expect(mockRender).toHaveBeenLastCalledWith(expect.objectContaining({ isParticipating: true }));
    });

    it('does not show the admin the banner', () => {
      renderWaiting('/admin/ABCDEFGH');

      expect(screen.queryByText(WAITING_MESSAGE)).toBeNull();
    });

    it('lists waiting players for the admin, with a button to eject each one', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
      vi.stubGlobal('fetch', fetchMock);
      renderWaiting('/admin/ABCDEFGH', 'player-1');

      expect(screen.getByRole('heading', { name: 'Waiting to Join' })).toBeInTheDocument();
      expect(screen.getByText('Bob')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Eject' }));

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/admin/eject',
          expect.objectContaining({ body: JSON.stringify({ playerId: 'player-2', key: 'ABCDEFGH' }) })
        );
      });
    });

    it('does not list waiting players for players', () => {
      renderWaiting('/p/ABCDEFGH', 'player-1');

      expect(screen.queryByRole('heading', { name: 'Waiting to Join' })).toBeNull();
    });

    it('does not show the admin the waiting list while nobody is waiting', () => {
      setPathname('/admin/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockStage = 'playing';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      render(<App />);

      expect(screen.queryByRole('heading', { name: 'Waiting to Join' })).toBeNull();
    });
  });

  describe("the admin's Play panel", () => {
    /**
     * Render the admin console in the lobby, with Play on.
     * @param storedPlayerId The player id this device holds, if any.
     */
    function renderAdminConsole(storedPlayerId?: string) {
      setPathname('/admin/ABCDEFGH');
      if (storedPlayerId) localStorage.setItem('playerId', storedPlayerId);
      localStorage.setItem('playerName', 'Alice');
      mockStage = 'lobby';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      render(<App />);
    }

    it('asks an admin who has not joined yet to join as a player', () => {
      renderAdminConsole();

      expect(screen.getByText('You will join as a player. Enter your name below.')).toBeInTheDocument();
      expect(screen.getByText('Join as Player')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Join Game' })).toBeInTheDocument();
    });

    it("tells an admin who has joined which name they're playing as, and offers to change it", () => {
      renderAdminConsole('player-1');

      expect(screen.getByText("You're playing as Alice.")).toBeInTheDocument();
      expect(screen.getByText('Change Name')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
      expect(screen.queryByText('Join as Player')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Join Game' })).toBeNull();
    });

    it('keeps showing the name they play as until a new one is saved', () => {
      renderAdminConsole('player-1');

      fireEvent.change(screen.getByLabelText('Your Name'), { target: { value: 'Al' } });

      expect(screen.getByText("You're playing as Alice.")).toBeInTheDocument();
    });
  });

  describe('ejected players', () => {
    const EJECTED_MESSAGE = 'The admin ejected you from the game.';

    /**
     * Render App for someone whose device holds player-1's id, then show
     * them a state in which nobody has that id any more.
     * @param pathname Invite path (player or admin).
     * @param before State before the ejection.
     * @returns The render result.
     */
    function renderEjection(pathname: string, before = createServerState()) {
      setPathname(pathname);
      localStorage.setItem('playerId', 'player-1');
      mockUseServerState.mockReturnValue({ serverState: before, connection: 'Connected' });
      const result = render(<App />);
      mockUseServerState.mockReturnValue({
        serverState: { ...createServerState(), players: [{ id: 'player-2', name: 'Bob' }] },
        connection: 'Connected',
      });
      result.rerender(<App />);
      return result;
    }

    it('tells a player they were ejected, above the Join form', () => {
      renderEjection('/p/ABCDEFGH');

      expect(screen.getByText(EJECTED_MESSAGE)).toBeInTheDocument();
      expect(screen.getByLabelText('Your Name')).toBeInTheDocument();
    });

    it('tells a waiting player they were ejected', () => {
      renderEjection('/p/ABCDEFGH', {
        ...createServerState(),
        players: [{ id: 'player-2', name: 'Bob' }],
        waitingPlayers: [{ id: 'player-1', name: 'Alice' }],
      });

      expect(screen.getByText(EJECTED_MESSAGE)).toBeInTheDocument();
    });

    it('does not tell someone who never joined', () => {
      setPathname('/p/ABCDEFGH');
      localStorage.setItem('playerId', 'stale-id');
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      render(<App />);

      expect(screen.queryByText(EJECTED_MESSAGE)).toBeNull();
    });

    it('does not tell the admin, who leaves the game by turning off Play', () => {
      renderEjection('/admin/ABCDEFGH');

      expect(screen.queryByText(EJECTED_MESSAGE)).toBeNull();
    });

    it('stops telling them once they join again', () => {
      const { rerender } = renderEjection('/p/ABCDEFGH');

      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      rerender(<App />);

      expect(screen.queryByText(EJECTED_MESSAGE)).toBeNull();
    });
  });

  describe('inactive players', () => {
    /**
     * Render App with Alice and Bob in a game, and Bob holding it up or offline.
     * @param pathname Invite path (player or admin).
     * @param stage Lifecycle stage.
     * @param presence Who is inactive and who is offline.
     * @returns The fetch mock used for ejecting.
     */
    function renderWithBob(
      pathname: string,
      stage: LifecycleStage,
      presence: { inactivePlayerIds?: string[]; offlinePlayerIds?: string[] }
    ) {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
      vi.stubGlobal('fetch', fetchMock);
      setPathname(pathname);
      localStorage.setItem('playerId', 'player-1');
      mockStage = stage;
      mockUseServerState.mockReturnValue({
        serverState: {
          ...createServerState(),
          players: [{ id: 'player-1', name: 'Alice' }, { id: 'player-2', name: 'Bob' }],
          inactivePlayerIds: [],
          offlinePlayerIds: [],
          ...presence,
        },
        connection: 'Connected',
      });
      render(<App />);
      return fetchMock;
    }

    it('shows the admin who is holding up the round, with a button to eject them', () => {
      renderWithBob('/admin/ABCDEFGH', 'playing', { inactivePlayerIds: ['player-2'] });

      expect(screen.getByRole('heading', { name: 'Inactive' })).toBeInTheDocument();
      expect(screen.getByText('Bob')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Eject' })).toBeInTheDocument();
    });

    it('hides the Inactive panel while nobody is holding up the round', () => {
      renderWithBob('/admin/ABCDEFGH', 'playing', { offlinePlayerIds: ['player-2'] });

      expect(screen.queryByRole('heading', { name: 'Inactive' })).toBeNull();
    });

    it('does not show players the Inactive panel', () => {
      renderWithBob('/p/ABCDEFGH', 'playing', { inactivePlayerIds: ['player-2'] });

      expect(screen.queryByRole('heading', { name: 'Inactive' })).toBeNull();
    });

    it('asks before ejecting someone mid-round, and ejects them on Confirm', async () => {
      const fetchMock = renderWithBob('/admin/ABCDEFGH', 'playing', { inactivePlayerIds: ['player-2'] });

      fireEvent.click(screen.getByRole('button', { name: 'Eject' }));
      expect(screen.getByRole('heading', { name: 'Eject Bob?' })).toBeInTheDocument();
      expect(screen.queryByText('Ejecting Bob will end the round.')).toBeNull();
      expect(fetchMock).not.toHaveBeenCalledWith('/api/admin/eject', expect.anything());

      fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/admin/eject',
          expect.objectContaining({ body: JSON.stringify({ playerId: 'player-2', key: 'ABCDEFGH' }) })
        );
      });
    });

    it('does not eject when the admin cancels', () => {
      const fetchMock = renderWithBob('/admin/ABCDEFGH', 'playing', { inactivePlayerIds: ['player-2'] });

      fireEvent.click(screen.getByRole('button', { name: 'Eject' }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('heading', { name: 'Eject Bob?' })).toBeNull();
      expect(fetchMock).not.toHaveBeenCalledWith('/api/admin/eject', expect.anything());
    });

    it('warns that ejecting will end the round in games where it does', () => {
      mockPlugin.config = { ...baseConfig, ejectingEndsRound: true };
      renderWithBob('/admin/ABCDEFGH', 'playing', { inactivePlayerIds: ['player-2'] });

      fireEvent.click(screen.getByRole('button', { name: 'Eject' }));

      expect(screen.getByText('Ejecting Bob will end the round.')).toBeInTheDocument();
    });

    it('lists offline players between rounds, and ejects them without asking', async () => {
      const fetchMock = renderWithBob('/admin/ABCDEFGH', 'between-rounds', {
        inactivePlayerIds: [],
        offlinePlayerIds: ['player-2'],
      });

      expect(screen.getByRole('heading', { name: 'Inactive' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Eject' }));

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith('/api/admin/eject', expect.anything());
      });
    });
  });

  describe('ejection notice', () => {
    /**
     * Render App for a player after Bob was ejected.
     * @param roundEnded Whether ejecting Bob ended the round.
     */
    function renderAfterEjection(roundEnded: boolean) {
      setPathname('/p/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockUseServerState.mockReturnValue({
        serverState: { ...createServerState(), ejection: { name: 'Bob', roundEnded } },
        connection: 'Connected',
      });
      render(<App />);
    }

    it('tells everyone who was ejected', () => {
      renderAfterEjection(false);

      expect(screen.getByText('Bob was ejected.')).toBeInTheDocument();
    });

    it('says when ejecting them ended the round', () => {
      renderAfterEjection(true);

      expect(screen.getByText('Bob was ejected, so the round ended.')).toBeInTheDocument();
    });

    it('shows nothing when nobody has been ejected', () => {
      setPathname('/p/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockUseServerState.mockReturnValue({ serverState: { ...createServerState(), ejection: null }, connection: 'Connected' });
      render(<App />);

      expect(screen.queryByText(/was ejected/)).toBeNull();
    });
  });

  describe('offline players', () => {
    it("marks offline players in the admin's Players list", () => {
      setPathname('/admin/ABCDEFGH');
      mockStage = 'lobby';
      mockUseServerState.mockReturnValue({
        serverState: {
          ...createServerState(),
          players: [{ id: 'player-1', name: 'Alice' }, { id: 'player-2', name: 'Bob' }],
          offlinePlayerIds: ['player-2'],
        },
        connection: 'Connected',
      });
      render(<App />);

      expect(screen.getByText('Bob').closest('li')).toHaveTextContent('Offline');
      expect(screen.getByText('Alice').closest('li')).not.toHaveTextContent('Offline');
    });

    it('marks offline waiting players', () => {
      setPathname('/admin/ABCDEFGH');
      mockStage = 'playing';
      mockUseServerState.mockReturnValue({
        serverState: { ...createServerState(), waitingPlayers: [{ id: 'player-3', name: 'Carol' }], offlinePlayerIds: ['player-3'] },
        connection: 'Connected',
      });
      render(<App />);

      expect(screen.getByText('Carol').closest('li')).toHaveTextContent('Offline');
    });

    it('sends heartbeats with the player id', () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 });
      vi.stubGlobal('fetch', fetchMock);
      setPathname('/p/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      render(<App />);

      expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/heartbeat\?key=ABCDEFGH&page=\w+&playerId=player-1$/), expect.objectContaining({ method: 'POST' }));
    });
  });

  describe('taking over as admin', () => {
    const OFFER = 'The admin may be offline. Tap to take over.';

    /**
     * Render App with a take-over state.
     * @param pathname Invite path (player or admin).
     * @param takeover Take-over state from the server.
     * @param playerId Id of the person viewing.
     */
    function renderTakeover(pathname: string, takeover: object, playerId = 'player-1') {
      setPathname(pathname);
      localStorage.setItem('playerId', playerId);
      mockStage = 'lobby';
      mockUseServerState.mockReturnValue({
        serverState: { ...createServerState(), takeover: { available: false, noAdminYet: false, request: null, ...takeover } },
        connection: 'Connected',
      });
      render(<App />);
    }

    it('offers a current player the chance to take over', () => {
      renderTakeover('/p/ABCDEFGH', { available: true });
      expect(screen.getByRole('button', { name: OFFER })).toBeInTheDocument();
    });

    it('offers it above the medal tally in the lobby', () => {
      setPathname('/p/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockUseServerState.mockReturnValue({
        serverState: {
          ...createServerState('lobby'),
          takeover: { available: true, noAdminYet: false, request: null },
          olympics: { Alice: { gold: 1, silver: 0, bronze: 0, total: 1 } },
        },
        connection: 'Connected',
      });
      render(<App />);

      const offer = screen.getByRole('button', { name: OFFER });
      const tally = screen.getByText('Medal Tally');
      expect(offer.compareDocumentPosition(tally) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('does not offer it to someone who has not joined', () => {
      renderTakeover('/p/ABCDEFGH', { available: true }, 'stranger');
      expect(screen.queryByRole('button', { name: OFFER })).toBeNull();
    });

    it('does not offer it to the admin', () => {
      renderTakeover('/admin/ABCDEFGH', { available: true });
      expect(screen.queryByRole('button', { name: OFFER })).toBeNull();
    });

    it('asks the admin when someone wants to take over', () => {
      renderTakeover('/admin/ABCDEFGH', { request: { playerId: 'player-2', name: 'Bob', endsAt: Date.now() + 15000 } });
      expect(screen.getByRole('heading', { name: 'Bob wants to take over as admin.' })).toBeInTheDocument();
    });

    it('tells everyone else who has asked', () => {
      renderTakeover('/p/ABCDEFGH', { request: { playerId: 'player-2', name: 'Bob', endsAt: Date.now() + 15000 } });
      expect(screen.getByText('Bob has asked to take over.')).toBeInTheDocument();
    });

    it('tells a player who has just taken over that they are now the admin', () => {
      sessionStorage.setItem('becameAdmin', '1');
      renderTakeover('/admin/ABCDEFGH', {});
      expect(screen.getByText("You're now the admin.")).toBeInTheDocument();
    });

    it('shows the new admin that notice above the admin console', () => {
      sessionStorage.setItem('becameAdmin', '1');
      renderTakeover('/admin/ABCDEFGH', {});

      const notice = screen.getByText("You're now the admin.");
      const playPanel = screen.getByText('Admin-only/Player');
      expect(notice.compareDocumentPosition(playPanel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  });
});

