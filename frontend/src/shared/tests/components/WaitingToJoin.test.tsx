import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { WaitingToJoin } from '../../components/WaitingToJoin';
import { renderWithColours, avatarsIn } from '../renderWithColours';

const players = [{ id: 'p2', name: 'Bob' }, { id: 'p3', name: 'Cy' }];

/**
 * Show the waiting players as the Game Master sees them during a game.
 * @param onUnauthorized Called when the access key is refused.
 * @returns The render result.
 */
function show(onUnauthorized = vi.fn()) {
  return renderWithColours(
    <WaitingToJoin players={players} offlineIds={['p3']} accessKey="GMKEY" onUnauthorized={onUnauthorized} />,
    { p2: 4, p3: 1 },
  );
}

describe('WaitingToJoin', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows each waiting player as a chip in their colour, marking anyone away', () => {
    const { container } = show();
    expect(screen.getByRole('heading', { name: 'Waiting to Join' })).toBeInTheDocument();
    expect(avatarsIn(container)).toEqual(['B:player-avatar-4', 'C:player-avatar-1']);
    expect(screen.getByRole('button', { name: /Cy/ })).toHaveTextContent('away');
  });

  it('shows Eject only once a player is tapped', () => {
    show();
    expect(screen.queryByRole('button', { name: 'Eject' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Bob' }));
    expect(screen.getByRole('button', { name: 'Eject' })).toBeInTheDocument();
  });

  it('ejects the tapped player straight away, as before', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    vi.stubGlobal('fetch', fetchMock);
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Bob' }));
    fireEvent.click(screen.getByRole('button', { name: 'Eject' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/game-master/eject',
      expect.objectContaining({ body: JSON.stringify({ playerId: 'p2', key: 'GMKEY' }) })));
    expect(screen.queryByRole('button', { name: 'Eject' })).toBeNull();
  });

  it('says so when the ejection does not work', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }));
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Bob' }));
    fireEvent.click(screen.getByRole('button', { name: 'Eject' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not eject them. Try again.');
  });

  it('hands a refused access key back to the app', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) }));
    const onUnauthorized = vi.fn();
    show(onUnauthorized);
    fireEvent.click(screen.getByRole('button', { name: 'Bob' }));
    fireEvent.click(screen.getByRole('button', { name: 'Eject' }));
    await waitFor(() => expect(onUnauthorized).toHaveBeenCalled());
  });
});
