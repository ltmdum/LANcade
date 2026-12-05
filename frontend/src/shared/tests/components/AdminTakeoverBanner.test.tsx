import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { AdminTakeoverState } from '@lancade/shared';
import { AdminTakeoverBanner } from '../../components/AdminTakeoverBanner';

const OFFER = 'The admin may be offline. Tap to take over.';
const none: AdminTakeoverState = { available: false, noAdminYet: false, request: null };
const offered: AdminTakeoverState = { available: true, noAdminYet: false, request: null };

/**
 * A fetch response.
 * @param status HTTP status.
 * @param body JSON body.
 * @returns Response-like object.
 */
function response(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

describe('AdminTakeoverBanner', () => {
  const fetchMock = vi.fn();
  const onBecameAdmin = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    onBecameAdmin.mockReset();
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
  function renderFor(takeover: AdminTakeoverState) {
    return render(<AdminTakeoverBanner takeover={takeover} playerId="bob" accessKey="PK" onBecameAdmin={onBecameAdmin} />);
  }

  it('offers a take-over when the admin may be offline', () => {
    renderFor(offered);
    expect(screen.getByRole('button', { name: OFFER })).toBeInTheDocument();
  });

  it('offers to become the admin when there has never been one', () => {
    renderFor({ ...offered, noAdminYet: true });
    expect(screen.getByRole('button', { name: 'Tap to become the admin.' })).toBeInTheDocument();
  });

  it('shows nothing when no take-over is possible', () => {
    const { container } = renderFor(none);
    expect(container).toBeEmptyDOMElement();
  });

  it('tells the player who asked that the admin is being asked', () => {
    renderFor({ ...none, request: { playerId: 'bob', name: 'Bob', endsAt: 0 } });
    expect(screen.getByText('Asking the admin…')).toBeInTheDocument();
  });

  it('tells everyone else who asked', () => {
    renderFor({ ...none, request: { playerId: 'alice', name: 'Alice', endsAt: 0 } });
    expect(screen.getByText('Alice has asked to take over.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('asks, then becomes admin once the request is granted', async () => {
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
    rerender(<AdminTakeoverBanner takeover={{ ...none, request: { playerId: 'bob', name: 'Bob', endsAt: 0 } }} playerId="bob" accessKey="PK" onBecameAdmin={onBecameAdmin} />);
    rerender(<AdminTakeoverBanner takeover={none} playerId="bob" accessKey="PK" onBecameAdmin={onBecameAdmin} />);

    await waitFor(() => expect(onBecameAdmin).toHaveBeenCalledWith('NEWKEY'));
    expect(fetchMock).toHaveBeenLastCalledWith('/api/takeover/claim', expect.objectContaining({
      body: JSON.stringify({ token: 'T', key: 'PK' }),
    }));
  });

  it('becomes admin straight away when there was nobody to ask', async () => {
    fetchMock
      .mockResolvedValueOnce(response(200, { token: 'T' }))
      .mockResolvedValueOnce(response(200, { key: 'NEWKEY' }));
    renderFor({ ...offered, noAdminYet: true });

    fireEvent.click(screen.getByRole('button', { name: 'Tap to become the admin.' }));

    await waitFor(() => expect(onBecameAdmin).toHaveBeenCalledWith('NEWKEY'));
  });

  it('does not become admin when the admin declines', async () => {
    fetchMock
      .mockResolvedValueOnce(response(200, { token: 'T' }))
      .mockResolvedValue(response(403, { error: 'not_granted' }));
    const { rerender } = renderFor(offered);
    fireEvent.click(screen.getByRole('button', { name: OFFER }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    rerender(<AdminTakeoverBanner takeover={{ ...none, request: { playerId: 'bob', name: 'Bob', endsAt: 0 } }} playerId="bob" accessKey="PK" onBecameAdmin={onBecameAdmin} />);
    rerender(<AdminTakeoverBanner takeover={none} playerId="bob" accessKey="PK" onBecameAdmin={onBecameAdmin} />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(onBecameAdmin).not.toHaveBeenCalled();
  });
});
