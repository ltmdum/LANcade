import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PlayerList } from '../../components/PlayerList';

// Mock fetch globally
const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('PlayerList component', () => {
  const defaultPlayers = [
    { id: 'player-1', name: 'Alice' },
    { id: 'player-2', name: 'Bob' },
    { id: 'player-3', name: 'Charlie' },
  ];

  beforeEach(() => {
    mockFetch.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows each player in their colour', () => {
    const { container } = render(<PlayerList players={defaultPlayers} colours={{ 'player-1': 4, 'player-2': 0 }} />);
    const avatars = container.querySelectorAll('.player-avatar');
    expect(avatars[0]).toHaveClass('player-avatar-4');
    expect(avatars[1]).toHaveClass('player-avatar-0');
    expect(avatars[2].className).toBe('player-avatar');
  });

  it('cuts long names short rather than wrapping them', () => {
    render(<PlayerList players={[{ id: 'p', name: 'Bartholomew Montgome' }]} />);
    expect(screen.getByText('Bartholomew Montgome')).toHaveClass('name-cut');
  });

  it('renders all player names', () => {
    render(<PlayerList players={defaultPlayers} />);

    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('Charlie')).toBeInTheDocument();
  });

  it('is titled "Players" by default', () => {
    render(<PlayerList players={defaultPlayers} />);

    expect(screen.getByRole('heading', { name: 'Players' })).toBeInTheDocument();
  });

  it('shows the title it is given', () => {
    render(<PlayerList players={defaultPlayers} title="Waiting to Join" />);

    expect(screen.getByRole('heading', { name: 'Waiting to Join' })).toBeInTheDocument();
  });

  it('shows "no players" message when list is empty', () => {
    render(<PlayerList players={[]} />);

    expect(screen.getByText(/no players yet/i)).toBeInTheDocument();
  });

  it('does not show eject buttons when no access key', () => {
    render(<PlayerList players={defaultPlayers} />);

    expect(screen.queryByRole('button', { name: /eject/i })).not.toBeInTheDocument();
  });

  it('shows eject buttons when access key exists', () => {
    render(<PlayerList players={defaultPlayers} accessKey="game-master-123" />);

    const ejectButtons = screen.getAllByRole('button', { name: /eject/i });
    expect(ejectButtons.length).toBe(3);
  });

  it('calls API when eject is clicked', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ ok: true }),
    });

    render(
      <PlayerList
        players={defaultPlayers}
        accessKey="game-master-123"
        onUnauthorized={vi.fn()}
      />
    );

    const ejectButtons = screen.getAllByRole('button', { name: /eject/i });
    fireEvent.click(ejectButtons[0]); // Eject Alice

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/game-master/eject', expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ playerId: 'player-1', key: 'game-master-123' }),
      }));
    });
  });

  it('calls onUnauthorized when API returns 401', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: () => Promise.resolve({ error: 'unauthorized' }),
    });

    const onUnauthorized = vi.fn();
    render(
      <PlayerList
        players={defaultPlayers}
        accessKey="game-master-123"
        onUnauthorized={onUnauthorized}
      />
    );

    const ejectButtons = screen.getAllByRole('button', { name: /eject/i });
    fireEvent.click(ejectButtons[0]);

    await waitFor(() => {
      expect(onUnauthorized).toHaveBeenCalled();
    });
  });

  it('disables eject button while ejecting', async () => {
    // Create a promise that we can control
    let resolvePromise: (value: unknown) => void;
    const promise = new Promise((resolve) => {
      resolvePromise = resolve;
    });
    mockFetch.mockReturnValueOnce(promise);

    render(
      <PlayerList
        players={defaultPlayers}
        accessKey="game-master-123"
        onUnauthorized={vi.fn()}
      />
    );

    const ejectButtons = screen.getAllByRole('button', { name: /eject/i });
    fireEvent.click(ejectButtons[0]);

    // Button should show "..." while ejecting
    expect(screen.getByText('...')).toBeInTheDocument();

    // Resolve the promise
    resolvePromise!({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ ok: true }),
    });

    await waitFor(() => {
      expect(screen.queryByText('...')).not.toBeInTheDocument();
    });
  });

  describe('confirming before an ejection', () => {
    const confirmEject = (name: string) => ({ title: `Eject ${name}?`, message: `Ejecting ${name} will end the round.` });

    it('asks first, and ejects on Confirm', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }) });
      render(<PlayerList players={defaultPlayers} accessKey="game-master-123" confirmEject={confirmEject} />);

      fireEvent.click(screen.getAllByRole('button', { name: 'Eject' })[1]);

      expect(screen.getByRole('heading', { name: 'Eject Bob?' })).toBeInTheDocument();
      expect(screen.getByText('Ejecting Bob will end the round.')).toBeInTheDocument();
      expect(mockFetch).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/game-master/eject', expect.objectContaining({
          body: JSON.stringify({ playerId: 'player-2', key: 'game-master-123' }),
        }));
      });
      expect(screen.queryByRole('heading', { name: 'Eject Bob?' })).toBeNull();
    });

    it('does not eject when cancelled', () => {
      render(<PlayerList players={defaultPlayers} accessKey="game-master-123" confirmEject={confirmEject} />);

      fireEvent.click(screen.getAllByRole('button', { name: 'Eject' })[1]);
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(mockFetch).not.toHaveBeenCalled();
      expect(screen.queryByRole('heading', { name: 'Eject Bob?' })).toBeNull();
    });
  });

  it('marks offline players', () => {
    render(<PlayerList players={defaultPlayers} offlineIds={['player-2']} />);

    expect(screen.getByText('Bob').closest('li')).toHaveTextContent('Offline');
    expect(screen.getByText('Alice').closest('li')).not.toHaveTextContent('Offline');
  });
});

