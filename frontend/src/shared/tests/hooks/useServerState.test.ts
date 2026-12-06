import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useServerState, RECONNECT_AFTER_CLOSE_MS } from '../../hooks/useServerState';
import { PAGE_ID } from '../../utils/pageId';

/** A stand-in for the browser's EventSource that tests can drive. */
class FakeEventSource {
  static CLOSED = 2;
  static instances: FakeEventSource[] = [];
  readyState = 0;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private listeners = new Map<string, (event: { data: string }) => void>();

  constructor(public url: string) {
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (event: { data: string }) => void) {
    this.listeners.set(type, listener);
  }

  /**
   * Deliver a server event.
   * @param type Event type.
   * @param data Event payload.
   */
  emit(type: string, data: unknown) {
    this.listeners.get(type)?.({ data: JSON.stringify(data) });
  }

  close() {
    this.readyState = FakeEventSource.CLOSED;
  }
}

/**
 * A fetch response.
 * @param status HTTP status.
 * @param body JSON body.
 * @returns Response-like object.
 */
function response(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

describe('useServerState', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    FakeEventSource.instances = [];
    fetchMock.mockReset().mockResolvedValue(response(200, { players: [] }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('EventSource', FakeEventSource);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('names the page when it connects, so the Game Master page can always reconnect', async () => {
    renderHook(() => useServerState({ accessKey: 'KEY' }));

    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    expect(fetchMock).toHaveBeenCalledWith(`/api/state?key=KEY&page=${PAGE_ID}`);
    expect(FakeEventSource.instances[0].url).toBe(`/api/events?key=KEY&page=${PAGE_ID}`);
  });

  it('goes to the player link when the Game Master role has been handed over', async () => {
    fetchMock.mockResolvedValue(response(410, { error: 'game_master_handed_over', playerUrl: '/p/PK?newGameMaster=Alice' }));
    const onHandedOver = vi.fn();
    const onUnauthorized = vi.fn();

    renderHook(() => useServerState({ accessKey: 'OLD', onHandedOver, onUnauthorized }));

    await waitFor(() => expect(onHandedOver).toHaveBeenCalledWith('/p/PK?newGameMaster=Alice'));
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('goes to the player link when told during the session', async () => {
    const onHandedOver = vi.fn();
    renderHook(() => useServerState({ accessKey: 'KEY', onHandedOver }));
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));

    act(() => FakeEventSource.instances[0].emit('handover', { playerUrl: '/p/PK?newGameMaster=Alice' }));

    expect(onHandedOver).toHaveBeenCalledWith('/p/PK?newGameMaster=Alice');
  });

  it('starts again from scratch when the live connection closes for good', async () => {
    renderHook(() => useServerState({ accessKey: 'KEY' }));
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    vi.useFakeTimers();
    const source = FakeEventSource.instances[0];

    act(() => {
      source.readyState = FakeEventSource.CLOSED;
      source.onerror?.();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RECONNECT_AFTER_CLOSE_MS);
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
