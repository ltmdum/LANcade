import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { GameMasterTakeoverState } from '@lancade/shared';
import { GameMasterTakeoverBanner } from '../../components/GameMasterTakeoverBanner';

const OFFER = 'The Game Master may be offline. Tap to take over.';
const none: GameMasterTakeoverState = { available: false, noGameMasterYet: false, request: null };
const offered: GameMasterTakeoverState = { available: true, noGameMasterYet: false, request: null };

/**
 * A fetch response.
 * @param status HTTP status.
 * @param body JSON body.
 * @returns Response-like object.
 */
function response(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

describe('GameMasterTakeoverBanner', () => {
  const fetchMock = vi.fn();
  const onBecameGameMaster = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    onBecameGameMaster.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /**
   * Render the banner for Bob.
   * @param takeover Take-over state from the server.
   * @returns The render result.
   */
  function renderFor(takeover: GameMasterTakeoverState) {
    return render(<GameMasterTakeoverBanner takeover={takeover} playerId="bob" accessKey="PK" onBecameGameMaster={onBecameGameMaster} />);
  }

  it('offers a take-over when the Game Master may be offline', () => {
    renderFor(offered);
    expect(screen.getByRole('button', { name: OFFER })).toBeInTheDocument();
  });

  it('offers to become the Game Master when there has never been one', () => {
    renderFor({ ...offered, noGameMasterYet: true });
    expect(screen.getByRole('button', { name: "There's no Game Master yet. Tap to become the Game Master." })).toBeInTheDocument();
  });

  it('shows nothing when no take-over is possible', () => {
    const { container } = renderFor(none);
    expect(container).toBeEmptyDOMElement();
  });

  it('tells the player who asked that the Game Master is being asked', () => {
    renderFor({ ...none, request: { playerId: 'bob', name: 'Bob', endsAt: 0 } });
    expect(screen.getByText('Asking the Game Master…')).toBeInTheDocument();
  });

  it('tells everyone else who asked', () => {
    renderFor({ ...none, request: { playerId: 'alice', name: 'Alice', endsAt: 0 } });
    expect(screen.getByText('Alice has asked to take over.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('asks, then becomes Game Master once the request is granted', async () => {
    fetchMock
      .mockResolvedValueOnce(response(200, { token: 'T' }))
      .mockResolvedValueOnce(response(403, { error: 'not_granted' }))
      .mockResolvedValueOnce(response(200, { key: 'NEWKEY' }));
    const { rerender } = renderFor(offered);

    fireEvent.click(screen.getByRole('button', { name: OFFER }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/takeover/request', expect.objectContaining({
      body: JSON.stringify({ playerId: 'bob', key: 'PK' }),
    }));
    rerender(<GameMasterTakeoverBanner takeover={{ ...none, request: { playerId: 'bob', name: 'Bob', endsAt: 0 } }} playerId="bob" accessKey="PK" onBecameGameMaster={onBecameGameMaster} />);
    rerender(<GameMasterTakeoverBanner takeover={none} playerId="bob" accessKey="PK" onBecameGameMaster={onBecameGameMaster} />);

    await waitFor(() => expect(onBecameGameMaster).toHaveBeenCalledWith('NEWKEY'));
    expect(fetchMock).toHaveBeenLastCalledWith('/api/takeover/claim', expect.objectContaining({
      body: JSON.stringify({ token: 'T', key: 'PK' }),
    }));
  });

  it('becomes Game Master straight away when there was nobody to ask', async () => {
    fetchMock
      .mockResolvedValueOnce(response(200, { token: 'T' }))
      .mockResolvedValueOnce(response(200, { key: 'NEWKEY' }));
    renderFor({ ...offered, noGameMasterYet: true });

    fireEvent.click(screen.getByRole('button', { name: "There's no Game Master yet. Tap to become the Game Master." }));

    await waitFor(() => expect(onBecameGameMaster).toHaveBeenCalledWith('NEWKEY'));
  });

  it('does not become Game Master when the Game Master declines', async () => {
    fetchMock
      .mockResolvedValueOnce(response(200, { token: 'T' }))
      .mockResolvedValue(response(403, { error: 'not_granted' }));
    const { rerender } = renderFor(offered);
    fireEvent.click(screen.getByRole('button', { name: OFFER }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    rerender(<GameMasterTakeoverBanner takeover={{ ...none, request: { playerId: 'bob', name: 'Bob', endsAt: 0 } }} playerId="bob" accessKey="PK" onBecameGameMaster={onBecameGameMaster} />);
    rerender(<GameMasterTakeoverBanner takeover={none} playerId="bob" accessKey="PK" onBecameGameMaster={onBecameGameMaster} />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(onBecameGameMaster).not.toHaveBeenCalled();
  });
});
