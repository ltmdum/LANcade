import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import { CONNECTION_LOSS_GRACE_MS } from './shared/hooks/useSustainedConnectionLoss';
import App from './App';
import { PlayerAvatar } from './shared/components/PlayerAvatar';
import type { GamePluginConfig } from './plugins/types';
import type { GameCatalogueEntry, GameMasterTakeoverState, LifecycleStage } from '@lancade/shared';

// Mock useServerState to control server state in tests
const mockUseServerState = vi.fn();
vi.mock('./shared/hooks/useServerState', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./shared/hooks/useServerState')>()),
  useServerState: (...args: unknown[]) => mockUseServerState(...args),
}));

// The game catalogue, which the How to play sheet reads; empty unless a test fills it.
const { mockCatalogue } = vi.hoisted(() => ({ mockCatalogue: { games: [] as GameCatalogueEntry[] } }));
vi.mock('./shared/hooks/useCatalogue', () => ({ useCatalogue: () => mockCatalogue.games }));

/** The test game's catalogue entry. */
const TEST_GAME_ENTRY: GameCatalogueEntry = {
  id: 'testgame', name: 'Test Game', shortName: 'Test Game', tagline: 'A game for tests', medals: false,
  minPlayers: 1, icon: '<svg></svg>', howToPlay: ['First line', 'Second line', 'Third line'],
};

// Mock the game plugin registry
const mockRender = vi.fn(
  (props: { isGameMaster?: boolean; setShowConfig: (show: boolean) => void }) => (
    <div data-testid="game-view">
      Game rendered
      {props.isGameMaster && (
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
    offlinePlayerIds: [] as string[],
    sessionId: 'session-1',
    playerColours: {},
    joinPath: '/p/PLAYERKEY',
    firstPlayerGameMaster: false,
    offlineHost: false,
    gameMasterId: null as string | null,
    takeover: { available: false, noGameMasterYet: false, request: null } as GameMasterTakeoverState,
  };
}

/**
 * Set the window location pathname for the duration of a test.
 * @param pathname Pathname value to apply.
 * @param search Query string value to apply.
 */
function setPathname(pathname: string, search = '') {
  Object.defineProperty(window, 'location', {
    value: { ...window.location, pathname, search },
    writable: true,
  });
}

describe('App', () => {
  let originalPathname: string;

  beforeEach(() => {
    vi.clearAllMocks();
    mockStage = 'playing';
    mockPlugin.config = { ...baseConfig };
    mockCatalogue.games = [];
    originalPathname = window.location.pathname;
    localStorage.clear();
    // No case reaches a server: a request it doesn't answer itself fails, as with none running.
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  });

  afterEach(() => {
    // Unmount before the real fetch is back, so nothing sent on the way out reaches a server either.
    cleanup();
    vi.unstubAllGlobals();
    setPathname(originalPathname);
  });

  it('calls plugin render for Game Master whose playerId is in serverState.players', () => {
    // /gm/<key> path means Game Master mode. With a known playerId stored,
    // the Game Master is participating and the game view renders.
    setPathname('/gm/ABCDEFGH');
    localStorage.setItem('playerId', 'player-1');

    mockUseServerState.mockReturnValue({
      serverState: createServerState(),
      connection: 'Connected',
    });

    render(<App />);

    expect(mockRender).toHaveBeenCalled();
    expect(screen.getByTestId('game-view')).toBeInTheDocument();
  });

  it('calls plugin render for a Game Master who is spectating (gameMasterIsPlaying = false)', () => {
    // Game Master who has opted out of playing should still see the game view
    // even without a known playerId — canSeeGame is true for non-playing Game Master.
    setPathname('/gm/ABCDEFGH');
    localStorage.setItem('gameMasterIsPlaying', 'false');

    mockUseServerState.mockReturnValue({
      serverState: createServerState(),
      connection: 'Connected',
    });

    render(<App />);

    expect(mockRender).toHaveBeenCalled();
    expect(screen.getByTestId('game-view')).toBeInTheDocument();
  });

  it('does not render game view for unauthenticated non-player', () => {
    // No /gm/<key> or /p/<key> path — access.mode is 'none'.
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
    setPathname('/gm/ABCDEFGH');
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
    setPathname('/gm/ABCDEFGH');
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
    setPathname('/gm/ABCDEFGH');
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
     * @param pathname Invite path (player or Game Master).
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

    it('does not show the countdown to a Game Master who is only watching', () => {
      localStorage.setItem('gameMasterIsPlaying', 'false');
      renderPendingStart('/gm/ABCDEFGH');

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

  it('does not replay the countdown when a round starts after a Game Master start', () => {
    setPathname('/gm/ABCDEFGH');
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

  it('on an offline host, links to the app page for later instead of the stores', () => {
    setPathname('/p/ABCDEFGH');
    mockStage = 'complete';
    mockUseServerState.mockReturnValue({
      serverState: { ...createServerState(), offlineHost: true },
      connection: 'Connected',
    });

    render(<App />);
    expect(screen.getByRole('link', { name: 'Get the LANcade app' })).toBeDefined();
    expect(screen.queryByLabelText('Get LANcade on Google Play')).toBeNull();
  });

  it('does not show the app download links inside the app', () => {
    setPathname('/gm/GMKEY123', '?inApp');
    mockStage = 'complete';
    mockUseServerState.mockReturnValue({
      serverState: createServerState(),
      connection: 'Connected',
    });

    render(<App />);
    expect(screen.queryByText(/Enjoying the games/i)).toBeNull();
  });

  it('shows the app download links to a Game Master in a browser', () => {
    setPathname('/gm/GMKEY123');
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
    const BANNER = 'Lost connection to the host. Reconnecting…';

    /**
     * Render App mid-game with the given access path and connection status.
     * @param pathname Invite path (player or Game Master).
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

    it('runs the bar across the top of the page, outside the card', () => {
      renderMidGame('/p/ABCDEFGH', 'Connection lost. Reconnecting...');

      expect(screen.getByRole('alert').parentElement).toHaveClass('app-container');
    });

    it('shows the banner to the host as well', () => {
      renderMidGame('/gm/ABCDEFGH', 'Connection lost. Reconnecting...');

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
        expect(screen.queryByRole('button', { name: 'Rules' })).toBeNull();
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

    it('keeps the Game Master console visible to the host', () => {
      setPathname('/gm/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockStage = 'complete';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: LOST });
      render(<App />);

      advance(CONNECTION_LOSS_GRACE_MS);

      expect(screen.queryByText('Did you enjoy the games?')).toBeNull();
      expect(screen.getByRole('button', { name: /^Play / })).toBeInTheDocument();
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
    setPathname('/gm/ABCDEFGH');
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

    // The game completes and the Game Master returns to the menu.
    mockStage = 'complete';
    mockUseServerState.mockReturnValue({
      serverState: { ...createServerState() },
      connection: 'Connected',
    });
    rerender(<App />);

    fireEvent.click(screen.getByRole('button', { name: /back to menu/i }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/game-master/game',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ gameId: 'testgame', key: 'ABCDEFGH' }),
        })
      )
    );
  });

  it('does not wipe the game when going back to the menu before it is complete', async () => {
    setPathname('/gm/ABCDEFGH');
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
      '/api/game-master/game',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ gameId: 'testgame', key: 'ABCDEFGH' }),
      })
    );
  });

  describe('by lifecycle stage', () => {
    /**
     * Render App in the given stage.
     * @param pathname Invite path (player or Game Master).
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

    it("gives the game's screens everyone's party colours", () => {
      const original = mockRender.getMockImplementation();
      mockRender.mockImplementation(() => <div data-testid="game-view"><PlayerAvatar name="Alice" playerId="player-1" /></div>);
      try {
        setPathname('/p/ABCDEFGH');
        localStorage.setItem('playerId', 'player-1');
        mockStage = 'complete';
        mockUseServerState.mockReturnValue({ serverState: { ...createServerState(), playerColours: { 'player-1': 6 } }, connection: 'Connected' });
        render(<App />);

        expect(screen.getByTestId('game-view').querySelector('.player-avatar')).toHaveClass('player-avatar-6');
      } finally {
        mockRender.mockImplementation(original!);
      }
    });

    it('shows a player in the lobby the next game, not a round', () => {
      renderInStage('/p/ABCDEFGH', 'lobby');

      expect(screen.getByRole('region', { name: 'Next game' })).toHaveTextContent('Test Game');
      expect(screen.queryByRole('heading', { name: 'Category' })).toBeNull();
      expect(screen.queryByTestId('game-view')).toBeNull();
    });

    it.each<LifecycleStage>(['playing', 'between-rounds'])('shows End Game to the Game Master while the game is %s', (stage) => {
      renderInStage('/gm/ABCDEFGH', stage);

      expect(screen.getByRole('button', { name: 'End Game' })).toBeInTheDocument();
    });

    it('shows End Game to a Game Master who is not playing', () => {
      localStorage.setItem('gameMasterIsPlaying', 'false');
      setPathname('/gm/ABCDEFGH');
      mockStage = 'playing';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      render(<App />);

      expect(screen.getByRole('button', { name: 'End Game' })).toBeInTheDocument();
    });

    it('shows End Game to a Game Master with Play on who has not joined', () => {
      setPathname('/gm/ABCDEFGH');
      mockStage = 'playing';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      render(<App />);

      expect(screen.getByRole('button', { name: 'End Game' })).toBeInTheDocument();
    });

    it('shows a Game Master with Play on who has not joined the game as a spectator, without a banner', () => {
      setPathname('/gm/ABCDEFGH');
      mockStage = 'playing';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      render(<App />);

      expect(screen.getByTestId('game-view')).toBeInTheDocument();
      expect(mockRender).toHaveBeenLastCalledWith(expect.objectContaining({ isParticipating: false }));
      expect(screen.queryByRole('status')).toBeNull();
    });

    it('hides End Game once the game is complete', () => {
      const { rerender } = renderInStage('/gm/ABCDEFGH', 'playing');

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

  describe("players' screens", () => {
    /**
     * Render App for a player.
     * @param playerId The id this device holds, or "" before joining.
     * @param stage Lifecycle stage the server reports.
     * @param extra Extra server state fields.
     */
    function renderPlayer(playerId: string, stage: LifecycleStage, extra: object = {}) {
      setPathname('/p/ABCDEFGH');
      if (playerId) localStorage.setItem('playerId', playerId);
      mockStage = stage;
      mockUseServerState.mockReturnValue({ serverState: { ...createServerState(), ...extra }, connection: 'Connected' });
      return render(<App />);
    }

    it('asks someone who has not joined to join the party, with the game up next', () => {
      renderPlayer('', 'lobby');

      expect(screen.getByRole('heading', { name: 'Join the party' })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Up next' })).toHaveTextContent('Test Game');
      expect(screen.getByLabelText('Your name')).toBeInTheDocument();
    });

    it('tells someone joining mid-game which game is being played', () => {
      renderPlayer('', 'playing');

      expect(screen.getByRole('region', { name: 'Being played now' })).toHaveTextContent('Test Game');
      expect(screen.queryByTestId('game-view')).toBeNull();
    });

    it('lets a player in the lobby see who the Game Master is', () => {
      renderPlayer('player-1', 'lobby', {
        players: [{ id: 'player-1', name: 'Alice' }, { id: 'player-2', name: 'Bob' }],
        gameMasterId: 'player-2',
      });

      expect(screen.getByRole('status')).toHaveTextContent('Waiting for the Game Master to start');
      expect(screen.getByText('Bob').closest('button')).toHaveTextContent('Game Master');
    });

    it("moves a player's name to the new one when they change it", async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ playerId: 'player-1', name: 'Ali' }) }));
      renderPlayer('player-1', 'lobby');

      fireEvent.click(screen.getByRole('button', { name: 'Change your name' }));
      fireEvent.change(screen.getByRole('searchbox', { name: 'Your name' }), { target: { value: 'Ali' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() => expect(localStorage.getItem('playerName')).toBe('Ali'));
    });
  });

  describe('how to play', () => {
    /**
     * Render App for a player or the Game Master, with the test game in the catalogue.
     * @param pathname Invite path (player or Game Master).
     * @param stage Lifecycle stage the server reports.
     */
    function renderWithCatalogue(pathname: string, stage: LifecycleStage) {
      mockCatalogue.games = [TEST_GAME_ENTRY];
      setPathname(pathname);
      localStorage.setItem('playerId', 'player-1');
      mockStage = stage;
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      return render(<App />);
    }

    it.each(['/p/ABCDEFGH', '/gm/ABCDEFGH'])('shows Rules in the corner during a game, which opens how to play (%s)', (pathname) => {
      renderWithCatalogue(pathname, 'playing');

      fireEvent.click(screen.getByRole('button', { name: 'Rules' }));

      const sheet = screen.getByRole('dialog', { name: 'How to play Test Game' });
      expect(sheet).toHaveTextContent('First lineSecond lineThird line');
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it("waits for the game's details before offering Rules", () => {
      renderWithCatalogue('/p/ABCDEFGH', 'playing');
      cleanup();
      mockCatalogue.games = [];
      render(<App />);

      expect(screen.queryByRole('button', { name: 'Rules' })).toBeNull();
    });

    it('lets a player in the lobby open how to play', () => {
      renderWithCatalogue('/p/ABCDEFGH', 'lobby');

      fireEvent.click(screen.getByRole('button', { name: 'How to play' }));

      expect(screen.getByRole('dialog', { name: 'How to play Test Game' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Rules' })).toBeNull();
    });

    it('keeps Rules off the join screen, whose game card has How to play', () => {
      mockCatalogue.games = [TEST_GAME_ENTRY];
      setPathname('/p/ABCDEFGH');
      mockStage = 'playing';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      render(<App />);

      expect(screen.queryByRole('button', { name: 'Rules' })).toBeNull();
      expect(screen.getByRole('button', { name: 'How to play' })).toBeInTheDocument();
    });

    it("keeps Rules out of the Game Master's lobby", () => {
      renderWithCatalogue('/gm/ABCDEFGH', 'lobby');

      expect(screen.queryByRole('button', { name: 'Rules' })).toBeNull();
    });

    it('closes how to play when the game starts', () => {
      const { rerender } = renderWithCatalogue('/p/ABCDEFGH', 'lobby');
      fireEvent.click(screen.getByRole('button', { name: 'How to play' }));

      mockStage = 'playing';
      mockUseServerState.mockReturnValue({ serverState: createServerState('playing'), connection: 'Connected' });
      rerender(<App />);

      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  describe('waiting players', () => {
    const WAITING_MESSAGE = "You'll join at the start of the next round.";

    /**
     * Render App during a round in which Bob (player-2) is waiting to join.
     * @param pathname Invite path (player or Game Master).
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

      expect(screen.queryByLabelText('Your name')).toBeNull();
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

    it('does not show the Game Master the banner', () => {
      renderWaiting('/gm/ABCDEFGH');

      expect(screen.queryByText(WAITING_MESSAGE)).toBeNull();
    });

    it('shows the Game Master waiting players as chips; tapping one offers Eject', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
      vi.stubGlobal('fetch', fetchMock);
      renderWaiting('/gm/ABCDEFGH', 'player-1');

      expect(screen.getByRole('heading', { name: 'Waiting to Join' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Eject' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Bob' }));
      fireEvent.click(screen.getByRole('button', { name: 'Eject' }));

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/game-master/eject',
          expect.objectContaining({ body: JSON.stringify({ playerId: 'player-2', key: 'ABCDEFGH' }) })
        );
      });
    });

    it('does not list waiting players for players', () => {
      renderWaiting('/p/ABCDEFGH', 'player-1');

      expect(screen.queryByRole('heading', { name: 'Waiting to Join' })).toBeNull();
    });

    it('does not show the Game Master the waiting list while nobody is waiting', () => {
      setPathname('/gm/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockStage = 'playing';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      render(<App />);

      expect(screen.queryByRole('heading', { name: 'Waiting to Join' })).toBeNull();
    });
  });

  describe("the Game Master's own row", () => {
    /**
     * Render the Game Master's lobby, with Playing chosen.
     * @param storedPlayerId The player id this device holds, if any.
     */
    function renderLobby(storedPlayerId?: string) {
      setPathname('/gm/ABCDEFGH');
      if (storedPlayerId) localStorage.setItem('playerId', storedPlayerId);
      localStorage.setItem('playerName', 'Alice');
      mockStage = 'lobby';
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      render(<App />);
    }

    it('asks a Game Master who plays but has not joined for their name', () => {
      renderLobby();

      expect(screen.getByLabelText('Your name')).toHaveValue('Alice');
      expect(screen.getByRole('button', { name: 'Join' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Playing' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText('Add your name above to play, or switch to Watching')).toBeInTheDocument();
    });

    it('shows a Game Master who has joined under their name, with a way to change it', () => {
      renderLobby('player-1');

      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Change your name' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Join' })).toBeNull();
    });

    it('keeps showing their name until a new one is saved', () => {
      renderLobby('player-1');

      fireEvent.click(screen.getByRole('button', { name: 'Change your name' }));
      fireEvent.change(screen.getByRole('searchbox', { name: 'Your name' }), { target: { value: 'Al' } });

      expect(screen.getByText('Alice')).toBeInTheDocument();
    });

    it('takes a Game Master who switches to Watching out of the players', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
      vi.stubGlobal('fetch', fetchMock);
      renderLobby('player-1');

      fireEvent.click(screen.getByRole('button', { name: 'Watching' }));

      await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/game-master/eject', expect.anything()));
      expect(localStorage.getItem('playerId')).toBeNull();
      expect(localStorage.getItem('gameMasterIsPlaying')).toBe('false');
    });
  });

  describe('ejected players', () => {
    const EJECTED_MESSAGE = 'The Game Master ejected you from the game. You can join again.';

    /**
     * Render App for someone whose device holds player-1's id, then show
     * them a state in which nobody has that id any more.
     * @param pathname Invite path (player or Game Master).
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
      expect(screen.getByLabelText('Your name')).toBeInTheDocument();
    });

    it('does not call it an ejection when the session reset', () => {
      setPathname('/p/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockUseServerState.mockReturnValue({ serverState: createServerState(), connection: 'Connected' });
      const { rerender } = render(<App />);
      mockUseServerState.mockReturnValue({
        serverState: { ...createServerState(), players: [], sessionId: 'session-2' },
        connection: 'Connected',
      });
      rerender(<App />);

      expect(screen.queryByText(EJECTED_MESSAGE)).not.toBeInTheDocument();
      expect(screen.getByLabelText('Your name')).toBeInTheDocument();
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

    it('does not tell the Game Master, who leaves the game by turning off Play', () => {
      renderEjection('/gm/ABCDEFGH');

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
     * @param pathname Invite path (player or Game Master).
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

    it('shows the Game Master who is holding up the round, with a button to eject them', () => {
      renderWithBob('/gm/ABCDEFGH', 'playing', { inactivePlayerIds: ['player-2'] });

      expect(screen.getByRole('heading', { name: 'Holding up the game' })).toBeInTheDocument();
      expect(screen.getByText('Bob')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Eject' })).toBeInTheDocument();
    });

    it('hides the Holding up the game panel while nobody is holding up the round', () => {
      renderWithBob('/gm/ABCDEFGH', 'playing', { offlinePlayerIds: ['player-2'] });

      expect(screen.queryByRole('heading', { name: 'Holding up the game' })).toBeNull();
    });

    it('does not show players the Holding up the game panel', () => {
      renderWithBob('/p/ABCDEFGH', 'playing', { inactivePlayerIds: ['player-2'] });

      expect(screen.queryByRole('heading', { name: 'Holding up the game' })).toBeNull();
    });

    it('asks before ejecting someone mid-round, and ejects them on Confirm', async () => {
      const fetchMock = renderWithBob('/gm/ABCDEFGH', 'playing', { inactivePlayerIds: ['player-2'] });

      fireEvent.click(screen.getByRole('button', { name: 'Eject' }));
      expect(screen.getByRole('heading', { name: 'Eject Bob?' })).toBeInTheDocument();
      expect(screen.queryByText('Ejecting Bob will end the round.')).toBeNull();
      expect(fetchMock).not.toHaveBeenCalledWith('/api/game-master/eject', expect.anything());

      fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/game-master/eject',
          expect.objectContaining({ body: JSON.stringify({ playerId: 'player-2', key: 'ABCDEFGH' }) })
        );
      });
    });

    it('does not eject when the Game Master cancels', () => {
      const fetchMock = renderWithBob('/gm/ABCDEFGH', 'playing', { inactivePlayerIds: ['player-2'] });

      fireEvent.click(screen.getByRole('button', { name: 'Eject' }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('heading', { name: 'Eject Bob?' })).toBeNull();
      expect(fetchMock).not.toHaveBeenCalledWith('/api/game-master/eject', expect.anything());
    });

    it('warns that ejecting will end the round in games where it does', () => {
      mockPlugin.config = { ...baseConfig, ejectingEndsRound: true };
      renderWithBob('/gm/ABCDEFGH', 'playing', { inactivePlayerIds: ['player-2'] });

      fireEvent.click(screen.getByRole('button', { name: 'Eject' }));

      expect(screen.getByText('Ejecting Bob will end the round.')).toBeInTheDocument();
    });

    it('lists offline players between rounds, and ejects them without asking', async () => {
      const fetchMock = renderWithBob('/gm/ABCDEFGH', 'between-rounds', {
        inactivePlayerIds: [],
        offlinePlayerIds: ['player-2'],
      });

      expect(screen.getByRole('heading', { name: 'Holding up the game' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Eject' }));

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith('/api/game-master/eject', expect.anything());
      });
    });
  });

  describe('too few players', () => {
    /**
     * The server's state with Alice and Bob in a game that needs both of them.
     * @param stage Lifecycle stage.
     * @param extra State to add.
     */
    function twoPlayerState(stage: LifecycleStage, extra: object = {}) {
      return {
        serverState: {
          ...createServerState(stage),
          players: [{ id: 'player-1', name: 'Alice' }, { id: 'player-2', name: 'Bob' }],
          minPlayers: 2,
          ...extra,
        },
        connection: 'Connected',
      };
    }

    beforeEach(() => {
      setPathname('/gm/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
    });

    it('warns the Game Master that ejecting someone between rounds will end the game', () => {
      mockUseServerState.mockReturnValue(twoPlayerState('between-rounds', { offlinePlayerIds: ['player-2'] }));
      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'Eject' }));

      expect(screen.getByText('Ejecting Bob will end the game.')).toBeInTheDocument();
    });

    it('brings the Game Master back to the console when the game ends, with the notice above it', () => {
      mockUseServerState.mockReturnValue(twoPlayerState('playing'));
      const { rerender } = render(<App />);
      expect(screen.queryByRole('region', { name: 'Players' })).toBeNull();

      mockUseServerState.mockReturnValue(twoPlayerState('lobby', { ejection: { name: 'Bob', ended: 'game' } }));
      rerender(<App />);

      const notice = screen.getByText('Bob was ejected, so the game ended. Not enough players.');
      const console = screen.getByRole('region', { name: 'Players' });
      expect(notice.compareDocumentPosition(console) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('does not let the Game Master start with fewer players than the server says the game needs', () => {
      mockUseServerState.mockReturnValue(twoPlayerState('lobby', { minPlayers: 3 }));
      render(<App />);

      expect(screen.getByRole('button', { name: 'Play Test Game' })).toBeDisabled();
      expect(screen.getByText('Test Game needs 1 more player')).toBeInTheDocument();
    });
  });

  describe('ejection notice', () => {
    /**
     * Render App for a player after Bob was ejected.
     * @param ended What ejecting Bob ended, if anything.
     */
    function renderAfterEjection(ended: 'round' | null) {
      setPathname('/p/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockUseServerState.mockReturnValue({
        serverState: { ...createServerState(), ejection: { name: 'Bob', ended } },
        connection: 'Connected',
      });
      render(<App />);
    }

    it('tells everyone who was ejected', () => {
      renderAfterEjection(null);

      expect(screen.getByText('Bob was ejected.')).toBeInTheDocument();
    });

    it('says when ejecting them ended the round', () => {
      renderAfterEjection('round');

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
    it("marks offline players in the Game Master's lobby", () => {
      setPathname('/gm/ABCDEFGH');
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

      expect(screen.getByText('Bob').closest('button')).toHaveTextContent('away');
    });

    it('marks offline waiting players as away', () => {
      setPathname('/gm/ABCDEFGH');
      mockStage = 'playing';
      mockUseServerState.mockReturnValue({
        serverState: { ...createServerState(), waitingPlayers: [{ id: 'player-3', name: 'Carol' }], offlinePlayerIds: ['player-3'] },
        connection: 'Connected',
      });
      render(<App />);

      expect(screen.getByText('Carol').closest('button')).toHaveTextContent('away');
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

  describe('taking over as Game Master', () => {
    const OFFER = 'Take over as Game Master';

    /**
     * Render App with a take-over state.
     * @param pathname Invite path (player or Game Master).
     * @param takeover Take-over state from the server.
     * @param playerId Id of the person viewing.
     */
    function renderTakeover(pathname: string, takeover: object, playerId = 'player-1') {
      setPathname(pathname);
      localStorage.setItem('playerId', playerId);
      mockStage = 'lobby';
      mockUseServerState.mockReturnValue({
        serverState: { ...createServerState(), takeover: { available: false, noGameMasterYet: false, request: null, ...takeover } },
        connection: 'Connected',
      });
      render(<App />);
    }

    it('offers a current player the chance to take over', () => {
      renderTakeover('/p/ABCDEFGH', { available: true });
      expect(screen.getByRole('button', { name: OFFER })).toBeInTheDocument();
    });

    it('names the Game Master who may be offline, and drops the waiting line for the offer', () => {
      setPathname('/p/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockStage = 'lobby';
      mockUseServerState.mockReturnValue({
        serverState: {
          ...createServerState(),
          players: [{ id: 'player-1', name: 'Alice' }, { id: 'player-2', name: 'Sam' }],
          gameMasterId: 'player-2',
          takeover: { available: true, noGameMasterYet: false, request: null },
        },
        connection: 'Connected',
      });
      render(<App />);

      expect(screen.getByRole('region', { name: 'The Game Master may be offline' })).toHaveTextContent("Sam hasn't been seen for a while.");
      expect(screen.queryByText('Waiting for the Game Master to start')).toBeNull();
    });

    it('offers it above the medals in the lobby', () => {
      setPathname('/p/ABCDEFGH');
      localStorage.setItem('playerId', 'player-1');
      mockUseServerState.mockReturnValue({
        serverState: {
          ...createServerState('lobby'),
          takeover: { available: true, noGameMasterYet: false, request: null },
          olympics: { Alice: { gold: 1, silver: 0, bronze: 0, total: 1 } },
        },
        connection: 'Connected',
      });
      render(<App />);

      const offer = screen.getByRole('button', { name: OFFER });
      const tally = screen.getByRole('table');
      expect(offer.compareDocumentPosition(tally) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('does not offer it to someone who has not joined', () => {
      renderTakeover('/p/ABCDEFGH', { available: true }, 'stranger');
      expect(screen.queryByRole('button', { name: OFFER })).toBeNull();
    });

    it('does not offer it to the Game Master', () => {
      renderTakeover('/gm/ABCDEFGH', { available: true });
      expect(screen.queryByRole('button', { name: OFFER })).toBeNull();
    });

    it('asks the Game Master when someone wants to take over', () => {
      renderTakeover('/gm/ABCDEFGH', { request: { playerId: 'player-2', name: 'Bob', endsAt: Date.now() + 15000 } });
      expect(screen.getByRole('heading', { name: 'Bob wants to take over as Game Master.' })).toBeInTheDocument();
    });

    it('tells everyone else who has asked', () => {
      renderTakeover('/p/ABCDEFGH', { request: { playerId: 'player-2', name: 'Bob', endsAt: Date.now() + 15000 } });
      expect(screen.getByText('Bob has asked to take over.')).toBeInTheDocument();
    });

    it('tells a player who has just taken over that they are now the Game Master', () => {
      sessionStorage.setItem('becameGameMaster', '1');
      renderTakeover('/gm/ABCDEFGH', {});
      expect(screen.getByText("You're now the Game Master.")).toBeInTheDocument();
    });

    it('fades the take-over notice out over its 5 seconds', () => {
      sessionStorage.setItem('becameGameMaster', '1');
      renderTakeover('/gm/ABCDEFGH', {});
      expect(screen.getByText("You're now the Game Master.")).toHaveClass('notice-fading');
    });

    it('shows the new Game Master that notice above the Game Master console', () => {
      sessionStorage.setItem('becameGameMaster', '1');
      renderTakeover('/gm/ABCDEFGH', {});

      const notice = screen.getByText("You're now the Game Master.");
      const playPanel = screen.getByRole('region', { name: 'Players' });
      expect(notice.compareDocumentPosition(playPanel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  });
});

