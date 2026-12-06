import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { TakeoverRequestDialog } from '../../components/TakeoverRequestDialog';

describe('TakeoverRequestDialog', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(100_000);
    fetchMock.mockReset().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** Render the dialog for Alice's request, which the server says ends in 15 s. */
  function renderDialog() {
    render(<TakeoverRequestDialog request={{ playerId: 'alice', name: 'Alice', endsAt: 115_000 }} clockSkew={0} accessKey="AK" />);
  }

  it('asks the Game Master, counting down to the handover', () => {
    renderDialog();

    expect(screen.getByRole('heading', { name: 'Alice wants to take over as Game Master.' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Decline (15)' })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('button', { name: 'Decline (10)' })).toBeInTheDocument();
  });

  it('hands over on Accept', async () => {
    renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/takeover/answer', expect.objectContaining({
      body: JSON.stringify({ accept: true, key: 'AK' }),
    })));
  });

  it('keeps the role on Decline', async () => {
    renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Decline (15)' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/takeover/answer', expect.objectContaining({
      body: JSON.stringify({ accept: false, key: 'AK' }),
    })));
  });
});
