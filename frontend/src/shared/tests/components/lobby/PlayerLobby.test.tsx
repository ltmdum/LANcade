import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import type { ServerState } from '@lancade/shared';
import { JoinScreen, PlayerLobby, type PlayerScreenProps } from '../../../components/lobby/PlayerLobby';
import type { GamePluginConfig } from '../../../../plugins/types';

const config: GamePluginConfig = {
  id: 'quickfire', name: 'Category Clash: Quick Fire', slogan: '',
  defaultTimer: { minutes: '01', seconds: '30' }, timerLabel: 'Time per round', sharesWordPool: true,
};
const entry = {
  id: 'quickfire', name: 'Category Clash: Quick Fire', shortName: 'Quick Fire', family: 'Category Clash',
  tagline: 'Most words in one category', howToPlay: ['a', 'b', 'c'], icon: '<svg/>', medals: true, minPlayers: 2,
};

/**
 * The server's state, with these changes.
 * @param extra Fields to change.
 */
function state(extra: object = {}): ServerState {
  return {
    serverTime: 0, lifecycleStage: 'lobby', players: [{ id: 'gm', name: 'Sam' }, { id: 'me', name: 'Jo' }, { id: 'p3', name: 'Priya' }],
    waitingPlayers: [], inactivePlayerIds: [], offlinePlayerIds: [], ejection: null, minPlayers: 2, sessionId: 's',
    playerColours: { gm: 0, me: 1, p3: 2 }, joinPath: '/p/PKEY', firstPlayerGameMaster: false, gameMasterId: 'gm',
    takeover: { available: false, noGameMasterYet: false, request: null },
    settings: { categories: ['Animals', 'Bands'], selectedCategory: 'Animals' }, game: { id: 'quickfire', name: 'Category Clash: Quick Fire' },
    games: [{ id: 'quickfire', name: 'Category Clash: Quick Fire' }], ...extra,
  } as unknown as ServerState;
}

/**
 * The props for a player's screen, with these changed.
 * @param overrides Props to change.
 */
function props(overrides: Partial<PlayerScreenProps> = {}): PlayerScreenProps {
  return {
    serverState: state(), config, entry, accessKey: 'PKEY', playerId: 'me', playerName: 'Jo',
    onNameSaved: vi.fn(), onHowToPlay: vi.fn(), ...overrides,
  };
}

describe('PlayerLobby', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('says the Game Master starts the game, and that sound helps', () => {
    render(<PlayerLobby {...props()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Waiting for the Game Master to start');
    expect(screen.getByRole('status')).toHaveTextContent('The games are better with sound on 🔊');
  });

  it('drops the waiting line while the take-over card shows above', () => {
    render(<PlayerLobby {...props({ serverState: state({ takeover: { available: true, noGameMasterYet: false, request: null } }) })} />);
    expect(screen.queryByText('Waiting for the Game Master to start')).toBeNull();
    expect(screen.getByRole('region', { name: 'Next game' })).toBeInTheDocument();
  });

  it("calls the game the first game until there's a Game Master", () => {
    render(<PlayerLobby {...props({ serverState: state({ takeover: { available: true, noGameMasterYet: true, request: null } }) })} />);
    expect(screen.getByRole('region', { name: 'First game' })).toHaveTextContent('Quick Fire');
  });

  it('shows the next game with its tagline and the options players can know, but not the round timer', () => {
    render(<PlayerLobby {...props()} />);
    const card = screen.getByRole('region', { name: 'Next game' });
    expect(card).toHaveTextContent('Category Clash');
    expect(card).toHaveTextContent('Quick Fire');
    expect(card).toHaveTextContent('Most words in one category');
    expect(card).toHaveTextContent('Animals');
    expect(card).not.toHaveTextContent('1:30');
  });

  it('opens how to play from the game card', () => {
    const onHowToPlay = vi.fn();
    render(<PlayerLobby {...props({ onHowToPlay })} />);
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }));
    expect(onHowToPlay).toHaveBeenCalled();
  });

  it('leaves out How to play until the catalogue arrives', () => {
    render(<PlayerLobby {...props({ entry: undefined, onHowToPlay: undefined })} />);
    expect(screen.getByRole('region', { name: 'Next game' })).toHaveTextContent('Category Clash: Quick Fire');
    expect(screen.queryByRole('button', { name: 'How to play' })).toBeNull();
  });

  it('shows you in your own row, and everyone else as chips with the Game Master labelled', () => {
    render(<PlayerLobby {...props()} />);
    const players = screen.getByRole('region', { name: 'Players' });
    expect(players).toHaveTextContent('Players · 3');
    expect(within(players).getByRole('button', { name: 'Change your name' })).toBeInTheDocument();
    expect(within(players).queryByRole('group', { name: 'Playing or watching' })).toBeNull();
    expect(within(players).getByText('Sam').closest('button')).toHaveTextContent('Game Master');
    expect(within(players).getByText('Priya').closest('button')).not.toHaveTextContent('Game Master');
    expect(within(players).getByText('Priya').closest('button')).toBeDisabled();
  });

  it('lets a player change their name', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ playerId: 'me', name: 'Joanna' }) }));
    const onNameSaved = vi.fn();
    render(<PlayerLobby {...props({ onNameSaved })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Change your name' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Your name' }), { target: { value: 'Joanna' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onNameSaved).toHaveBeenCalledWith('me', 'Joanna'));
  });

  it('shows the medals once someone has one', () => {
    const olympics = { Priya: { gold: 1, silver: 0, bronze: 0, total: 1 } };
    render(<PlayerLobby {...props({ serverState: state({ olympics }) })} />);
    expect(screen.getByRole('table')).toHaveTextContent('Priya');
  });
});

describe('the categories of a game with several', () => {
  const multicat = state({
    game: { id: 'multicat', name: 'Category Clash: Multicat' },
    settings: { categories: [], selectedCategory: '', selectedCategories: ['Things You Find in a Car', 'Bands', 'Actors'], categoryMode: 'multi' },
  });

  it('shows how many there are instead of a list cut short', () => {
    render(<PlayerLobby {...props({ serverState: multicat })} />);
    expect(screen.getByRole('button', { name: '3 categories ›' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Next game' })).not.toHaveTextContent('Bands');
  });

  it('opens them all, alphabetically, and closes again', () => {
    render(<JoinScreen {...props({ playerId: '', serverState: multicat })} />);
    fireEvent.click(screen.getByRole('button', { name: '3 categories ›' }));
    const sheet = screen.getByRole('dialog', { name: 'Categories' });
    expect(within(sheet).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Actors', 'Bands', 'Things You Find in a Car']);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says category, not categories, when there is one', () => {
    const one = state({ settings: { categories: [], selectedCategory: '', selectedCategories: ['Bands'], categoryMode: 'multi' } });
    render(<PlayerLobby {...props({ serverState: one })} />);
    expect(screen.getByRole('button', { name: '1 category ›' })).toBeInTheDocument();
  });
});

describe('JoinScreen', () => {
  it('asks for a name, with the game that is up next', () => {
    render(<JoinScreen {...props({ playerId: '' })} />);
    expect(screen.getByLabelText('Your name')).toHaveValue('Jo');
    expect(screen.getByRole('button', { name: 'Join' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Up next' })).toHaveTextContent('Quick Fire');
  });

  it.each(['playing', 'between-rounds'])('says the game is being played while it is %s', (lifecycleStage) => {
    render(<JoinScreen {...props({ playerId: '', serverState: state({ lifecycleStage }) })} />);
    expect(screen.getByRole('region', { name: 'Being played now' })).toHaveTextContent('Quick Fire');
  });

  it('opens how to play from the game card', () => {
    const onHowToPlay = vi.fn();
    render(<JoinScreen {...props({ playerId: '', onHowToPlay })} />);
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }));
    expect(onHowToPlay).toHaveBeenCalled();
  });

  it('says nothing about options before a game is chosen', () => {
    const { container } = render(<JoinScreen {...props({ playerId: '', config: undefined, onHowToPlay: undefined })} />);
    expect(container.querySelector('.lobby-game-options')).toBeNull();
  });
});
