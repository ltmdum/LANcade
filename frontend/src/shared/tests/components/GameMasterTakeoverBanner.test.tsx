import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { GameMasterTakeoverState } from '@lancade/shared';
import { GameMasterTakeoverBanner, offersTakeover } from '../../components/GameMasterTakeoverBanner';

const OFFER = 'Take over as Game Master';
const BECOME = 'Become the Game Master';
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
  function renderFor(takeover: GameMasterTakeoverState, gameMasterName?: string) {
    return render(<GameMasterTakeoverBanner takeover={takeover} playerId="bob" accessKey="PK" onBecameGameMaster={onBecameGameMaster} gameMasterName={gameMasterName} />);
  }

  it('offers a take-over in a card when the Game Master may be offline, naming them', () => {
    renderFor(offered, 'Sam');
    const card = screen.getByRole('region', { name: 'The Game Master may be offline' });
    expect(card).toHaveTextContent("Sam hasn't been seen for a while. You can take over so the games carry on.");
    expect(screen.getByRole('button', { name: OFFER })).toBeEnabled();
  });

  it('still makes sense when the Game Master was only watching', () => {
    renderFor(offered);
    expect(screen.getByRole('region', { name: 'The Game Master may be offline' })).toHaveTextContent("They haven't been seen for a while.");
  });

  it('offers to become the Game Master when there has never been one, saying what the Game Master does', () => {
    renderFor({ ...offered, noGameMasterYet: true });
    const card = screen.getByRole('region', { name: 'No Game Master yet' });
    expect(card).toHaveTextContent('The Game Master picks the games and starts each round for everyone.');
    expect(screen.getByRole('button', { name: BECOME })).toBeInTheDocument();
  });

  it('shows nothing when no take-over is possible', () => {
    const { container } = renderFor(none);
    expect(container).toBeEmptyDOMElement();
  });

  it('tells the player who asked when they take over, without claiming the Game Master is there, with the button held', () => {
    renderFor({ ...none, request: { playerId: 'bob', name: 'Bob', endsAt: 0 } });
    expect(screen.getByRole('region')).toHaveTextContent("You'll take over in 5 seconds unless the Game Master says no.");
    expect(screen.getByRole('button', { name: 'Taking over…' })).toBeDisabled();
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

    fireEvent.click(screen.getByRole('button', { name: BECOME }));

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

describe('offersTakeover', () => {
  it('is true for an offer or a request waiting for an answer, and false otherwise', () => {
    expect(offersTakeover(offered)).toBe(true);
    expect(offersTakeover({ ...none, request: { playerId: 'alice', name: 'Alice', endsAt: 0 } })).toBe(true);
    expect(offersTakeover(none)).toBe(false);
  });
});
