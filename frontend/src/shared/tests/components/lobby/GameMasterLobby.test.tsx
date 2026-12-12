import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { ServerState } from '@lancade/shared';
import { GameMasterLobby, type GameMasterLobbyProps } from '../../../components/lobby/GameMasterLobby';
import type { GamePluginConfig } from '../../../../plugins/types';

const config: GamePluginConfig = {
  id: 'quickfire', name: 'Category Clash: Quick Fire', slogan: '',
  defaultTimer: { minutes: '01', seconds: '30' }, timerLabel: 'Time per round', sharesWordPool: true,
};
const entry = { id: 'quickfire', name: 'Category Clash: Quick Fire', shortName: 'Quick Fire', family: 'Category Clash', tagline: 't', howToPlay: ['a', 'b', 'c'], icon: '<svg/>', medals: true, minPlayers: 2 };
const otherEntry = { id: 'telepathy', name: 'Telepathy', shortName: 'Telepathy', tagline: 't', howToPlay: ['a', 'b', 'c'], icon: '<svg/>', medals: false, minPlayers: 2 };

/**
 * The server's state in the lobby, with these changes.
 * @param extra Fields to change.
 */
function state(extra: object = {}): ServerState {
  return {
    serverTime: 0, lifecycleStage: 'lobby', players: [{ id: 'gm', name: 'Sam' }], waitingPlayers: [], inactivePlayerIds: [],
    offlinePlayerIds: [], ejection: null, minPlayers: 2, sessionId: 's', playerColours: { gm: 0 }, joinPath: '/p/PKEY',
    firstPlayerGameMaster: false, takeover: { available: false, noGameMasterYet: false, request: null },
    settings: { categories: ['Animals', 'Bands'], selectedCategory: 'Animals' }, game: { id: 'quickfire', name: 'Category Clash: Quick Fire' },
    games: [{ id: 'quickfire', name: 'Category Clash: Quick Fire' }], ...extra,
  } as unknown as ServerState;
}

let fetchMock: ReturnType<typeof vi.fn>;

/**
 * Show the lobby, with these props changed.
 * @param overrides Props to change.
 */
function renderLobby(overrides: Partial<GameMasterLobbyProps> = {}) {
  const props: GameMasterLobbyProps = {
    serverState: state(), config, accessKey: 'GKEY', playerId: 'gm', playerName: 'Sam', isPlaying: true,
    onPlayingChange: vi.fn(), onNameSaved: vi.fn(), onUnauthorized: vi.fn(), onStarted: vi.fn(), ...overrides,
  };
  render(<GameMasterLobby {...props} />);
  return props;
}

/** The body sent with the last request. */
function lastBody() {
  return JSON.parse(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][1].body);
}

/** The body sent with the request to this path. */
function bodySentTo(path: string) {
  const call = fetchMock.mock.calls.find(([url]) => url === path);
  return call && JSON.parse(call[1].body);
}

describe('GameMasterLobby', () => {
  beforeEach(() => {
    fetchMock = vi.fn(async (url: string) => ({
      ok: true, status: 200,
      json: async () => (url.startsWith('/api/catalogue') ? { games: [entry, otherEntry] } : { enabled: true }),
    }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('opens the invite while the Game Master is alone', () => {
    renderLobby();
    expect(screen.getByRole('img', { name: 'QR code for the join link' })).toBeInTheDocument();
  });

  it('keeps the invite closed once others are here', () => {
    renderLobby({ serverState: state({ players: [{ id: 'gm', name: 'Sam' }, { id: 'jo', name: 'Jo' }] }) });
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByRole('button', { name: 'Invite friends' })).toBeInTheDocument();
  });

  it('leaves out the invite in hands-off hosting, where the host screen shows the QR code', () => {
    renderLobby({ serverState: state({ firstPlayerGameMaster: true }) });
    expect(screen.queryByText('Invite friends')).toBeNull();
  });

  it('counts everyone here, and shows the others as chips', () => {
    renderLobby({ serverState: state({ players: [{ id: 'gm', name: 'Sam' }, { id: 'jo', name: 'Jo' }] }) });
    expect(screen.getByText('Players · 2')).toBeInTheDocument();
    expect(screen.getByText('Jo').closest('button')).toHaveClass('lobby-chip');
  });

  it('ejects a player from their chip', async () => {
    renderLobby({ serverState: state({ players: [{ id: 'gm', name: 'Sam' }, { id: 'jo', name: 'Jo' }] }) });
    fireEvent.click(screen.getByText('Jo'));
    fireEvent.click(screen.getByRole('button', { name: 'Eject' }));
    await waitFor(() => expect(bodySentTo('/api/game-master/eject')).toEqual({ playerId: 'jo', key: 'GKEY' }));
  });

  it('hands a refused key back when ejecting', async () => {
    const props = renderLobby({ serverState: state({ players: [{ id: 'gm', name: 'Sam' }, { id: 'jo', name: 'Jo' }] }) });
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });
    fireEvent.click(screen.getByText('Jo'));
    fireEvent.click(screen.getByRole('button', { name: 'Eject' }));
    await waitFor(() => expect(props.onUnauthorized).toHaveBeenCalled());
  });

  it('shows the next game from the catalogue, with its options summed up', async () => {
    renderLobby();
    expect(await screen.findByText('Quick Fire')).toBeInTheDocument();
    expect(screen.getByText('Category Clash')).toBeInTheDocument();
    expect(screen.getByText('1:30 · Animals')).toBeInTheDocument();
  });

  it('says how many more players the game needs', async () => {
    renderLobby();
    expect(await screen.findByText('Quick Fire needs 1 more player')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
  });

  it('starts the round with the chosen length', async () => {
    const props = renderLobby({ serverState: state({ players: [{ id: 'gm', name: 'Sam' }, { id: 'jo', name: 'Jo' }] }) });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(props.onStarted).toHaveBeenCalled());
    expect(bodySentTo('/api/game-master/start')).toMatchObject({ durationMs: 90000 });
  });

  it('starts a game without a round timer', async () => {
    renderLobby({ config: { ...config, hideTimer: true }, serverState: state({ players: [{ id: 'gm', name: 'Sam' }, { id: 'jo', name: 'Jo' }] }) });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(bodySentTo('/api/game-master/start')).toMatchObject({ durationMs: 1000 }));
  });

  it('shows the medals once anyone has one', () => {
    renderLobby({ serverState: state({ olympics: { Priya: { gold: 1, silver: 0, bronze: 0, total: 1 } } }) });
    expect(screen.getByText('Priya')).toBeInTheDocument();
  });

  it('puts the medals below the next game and Start, so the Game Master can start without scrolling', () => {
    renderLobby({ serverState: state({ olympics: { Priya: { gold: 1, silver: 0, bronze: 0, total: 1 } } }) });
    const start = screen.getByRole('button', { name: 'Start' });
    const medals = screen.getByRole('table');
    expect(start.compareDocumentPosition(medals) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('opens the options, and closes them with Done', () => {
    renderLobby();
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    expect(screen.getByRole('dialog', { name: /options$/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('changes the round length in the options, and starts with it', async () => {
    const props = renderLobby({ serverState: state({ players: [{ id: 'gm', name: 'Sam' }, { id: 'jo', name: 'Jo' }] }) });
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Time per round 1:30' }));
    fireEvent.click(screen.getByRole('option', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('2:30 · Animals')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(props.onStarted).toHaveBeenCalled());
    expect(bodySentTo('/api/game-master/start')).toMatchObject({ durationMs: 150000 });
  });

  it("saves a change to the game's own settings", async () => {
    renderLobby({ config: { ...config, hideTimer: true, gameSettings: [
      { key: 'winningScore', label: 'Points to win', type: 'select', options: [{ label: '25', value: 25 }, { label: '30', value: 30 }], defaultValue: 25 },
      { key: 'hardMode', label: 'Hard mode', type: 'switch', help: 'Green letters stay', defaultValue: 0 },
      { key: 'graceMs', label: 'Time to finish', type: 'duration', valueMultiplier: 1000 },
    ] } });
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Points to win 25' }));
    fireEvent.click(screen.getByRole('option', { name: '30' }));
    await waitFor(() => expect(bodySentTo('/api/game-master/settings')).toEqual({ settings: { winningScore: 30 }, key: 'GKEY' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Hard mode/ }));
    await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => url === '/api/game-master/settings')).toHaveLength(2));
    expect(lastBody()).toEqual({ settings: { hardMode: 1 }, key: 'GKEY' });
    fireEvent.click(screen.getByRole('button', { name: 'Time to finish 0:30' }));
    fireEvent.click(screen.getByRole('option', { name: '1' }));
    await waitFor(() => expect(lastBody()).toEqual({ settings: { graceMs: 90000 }, key: 'GKEY' }));
  });

  it('says when an option could not be changed', async () => {
    renderLobby({ config: { ...config, hideTimer: true, gameSettings: [
      { key: 'winningScore', label: 'Points to win', type: 'select', options: [{ label: '25', value: 25 }, { label: '30', value: 30 }], defaultValue: 25 },
    ] } });
    fetchMock.mockResolvedValue({ ok: false, status: 400, json: async () => ({}) });
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Points to win 25' }));
    fireEvent.click(screen.getByRole('option', { name: '30' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not change that option. Try again.');
  });

  it('turns No repeat words off', async () => {
    renderLobby();
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /No repeat words/ }));
    await waitFor(() => expect(bodySentTo('/api/game-master/word-reuse')).toEqual({ enabled: false, key: 'GKEY' }));
  });

  it('opens the categories from the options, and goes back to them', () => {
    renderLobby();
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Category Animals' }));
    expect(screen.getByRole('heading', { name: 'Category' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '‹ Options' }));
    expect(screen.getByRole('dialog', { name: /options$/ })).toBeInTheDocument();
  });

  it('opens the games to choose from, and goes back', async () => {
    renderLobby();
    await screen.findByText('Quick Fire');
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    expect(screen.getByRole('heading', { name: 'Choose a game' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '‹ Back' }));
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('chooses the next game from its preview', async () => {
    renderLobby({ serverState: state({ players: [{ id: 'gm', name: 'Sam' }, { id: 'jo', name: 'Jo' }] }) });
    await screen.findByText('Quick Fire');
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    fireEvent.click(screen.getByRole('button', { name: /Telepathy/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Telepathy' }));
    await waitFor(() => expect(bodySentTo('/api/game-master/game')).toEqual({ gameId: 'telepathy', key: 'GKEY' }));
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('says when the game could not be changed', async () => {
    renderLobby({ serverState: state({ players: [{ id: 'gm', name: 'Sam' }, { id: 'jo', name: 'Jo' }] }) });
    await screen.findByText('Quick Fire');
    fetchMock.mockResolvedValue({ ok: false, status: 409, json: async () => ({}) });
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    fireEvent.click(screen.getByRole('button', { name: /Telepathy/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Telepathy' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not change the game. Try again.');
  });

  it('says when the server could not be reached to change the game', async () => {
    renderLobby({ serverState: state({ players: [{ id: 'gm', name: 'Sam' }, { id: 'jo', name: 'Jo' }] }) });
    await screen.findByText('Quick Fire');
    fetchMock.mockRejectedValue(new Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    fireEvent.click(screen.getByRole('button', { name: /Telepathy/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Telepathy' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not change the game. Try again.');
  });

  it('hands a refused key back when changing the game', async () => {
    const props = renderLobby({ serverState: state({ players: [{ id: 'gm', name: 'Sam' }, { id: 'jo', name: 'Jo' }] }) });
    await screen.findByText('Quick Fire');
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    fireEvent.click(screen.getByRole('button', { name: /Telepathy/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Telepathy' }));
    await waitFor(() => expect(props.onUnauthorized).toHaveBeenCalled());
  });
});
