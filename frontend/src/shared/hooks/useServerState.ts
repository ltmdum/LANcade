import { useState, useEffect, useRef } from 'react';
import type { HandedOverResponse, HandoverEvent, ServerState } from '@lancade/shared';
import { PAGE_ID } from '../utils/pageId';

interface UseServerStateOptions {
  /** Access key from the invite URL, or empty when no link is present. */
  accessKey: string;
  /** Message shown when there is no key yet. */
  waitingMessage?: string;
  /** Called when the server rejects the current key. */
  onUnauthorized?: () => void;
  /**
   * Called when this Game Master link was retired because a player took over as
   * Game Master, with the player link to go to instead.
   */
  onHandedOver?: (playerUrl: string) => void;
}

interface UseServerStateReturn {
  serverState: ServerState | null;
  connection: string;
}

const GAME_MASTER_CONFLICT_RETRY_MS = 500;

/** How long to wait before starting again once the live connection has closed for good. */
export const RECONNECT_AFTER_CLOSE_MS = 2000;

/** Connection status reported when a live connection to the server drops. */
export const CONNECTION_LOST_MESSAGE = 'Connection lost. Reconnecting...';

/** What the live connection reports. */
interface LiveConnectionHandlers {
  onState: (state: ServerState) => void;
  onOpen: () => void;
  /** This Game Master link was retired by a take-over; go to the player link. */
  onHandedOver: (playerUrl: string) => void;
  /** The connection dropped; closedForGood when the browser won't retry it. */
  onError: (closedForGood: boolean) => void;
}

/**
 * Open the live connection to the host.
 * @param query Query string carrying the key and the page id.
 * @param handlers What to do with each event.
 * @returns The live connection.
 */
function openLiveConnection(query: string, handlers: LiveConnectionHandlers): EventSource {
  const eventSource = new EventSource(`/api/events?${query}`);
  eventSource.addEventListener('state', (event) => {
    const state: ServerState = JSON.parse(event.data);
    handlers.onState(state);
  });
  eventSource.addEventListener('handover', (event) => {
    const handover: HandoverEvent = JSON.parse(event.data);
    handlers.onHandedOver(handover.playerUrl);
  });
  eventSource.onopen = () => handlers.onOpen();
  eventSource.onerror = () => handlers.onError(eventSource.readyState === EventSource.CLOSED);
  return eventSource;
}

/**
 * Fetch the current server state. When the server's single Game Master slot is
 * occupied, report it once and keep polling, so the Game Master, whose previous
 * page is tearing down after a refresh, gets back in as soon as it frees.
 * @param query Query string carrying the key and the page id.
 * @param isCancelled Whether the caller has gone away.
 * @param onGameMasterConflict Called once if the Game Master slot is occupied.
 * @returns The first response that isn't a Game Master conflict, or null once cancelled.
 */
async function fetchStateOnceGameMasterSlotFree(
  query: string,
  isCancelled: () => boolean,
  onGameMasterConflict: () => void,
): Promise<Response | null> {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(`/api/state?${query}`);
    if (isCancelled()) return null;
    if (response.status !== 409) return response;
    if (attempt === 0) onGameMasterConflict();
    await new Promise((resolve) => setTimeout(resolve, GAME_MASTER_CONFLICT_RETRY_MS));
  }
}

/** What the first fetch of the server state said. */
type InitialState =
  | { kind: 'state'; state: ServerState }
  | { kind: 'handed-over'; playerUrl: string }
  | { kind: 'unauthorized' }
  | { kind: 'failed' };

/**
 * Read the first server state response: the state, or why there isn't one.
 * @param response The response to `/api/state`.
 * @returns What it said.
 */
async function readInitialState(response: Response): Promise<InitialState> {
  if (response.status === 410) {
    const body: HandedOverResponse = await response.json();
    return { kind: 'handed-over', playerUrl: body.playerUrl };
  }
  if (response.status === 401) return { kind: 'unauthorized' };
  if (!response.ok) return { kind: 'failed' };
  const state: ServerState = await response.json();
  return { kind: 'state', state };
}

/**
 * Subscribe to server state updates via SSE and HTTP fallback.
 * @param options Hook configuration options.
 * @returns Current server state and connection status.
 */
export function useServerState(options: UseServerStateOptions): UseServerStateReturn {
  const { accessKey, onUnauthorized, onHandedOver } = options;
  const waitingMessage = options.waitingMessage || 'Waiting for an invite link...';

  const [serverState, setServerState] = useState<ServerState | null>(null);
  const [connection, setConnection] = useState('Disconnected');
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (!accessKey) {
      setConnection(waitingMessage);
      setServerState(null);
      return () => {};
    }

    const query = `key=${encodeURIComponent(accessKey)}&page=${PAGE_ID}`;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function closeEventSource() {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    }

    function connectEvents() {
      closeEventSource();
      eventSourceRef.current = openLiveConnection(query, {
        onState: (state) => {
          if (cancelled) return;
          setServerState(state);
          setConnection('Connected');
        },
        onOpen: () => {
          if (!cancelled) setConnection('Connected');
        },
        onHandedOver: (playerUrl) => {
          if (!cancelled) onHandedOver?.(playerUrl);
        },
        onError: (closedForGood) => {
          if (cancelled) return;
          setConnection(CONNECTION_LOST_MESSAGE);
          // A refused reconnect (e.g. a retired Game Master link) closes it for good; start again to find out why.
          if (closedForGood && reconnectTimer === null) {
            reconnectTimer = setTimeout(() => {
              reconnectTimer = null;
              init();
            }, RECONNECT_AFTER_CLOSE_MS);
          }
        },
      });
    }

    async function init() {
      setConnection('Connecting...');
      try {
        const response = await fetchStateOnceGameMasterSlotFree(query, () => cancelled, () => {
          setConnection('Game Master already connected. Only one Game Master at a time.');
        });
        const initial = response && (await readInitialState(response));
        if (cancelled || !initial) return;
        if (initial.kind === 'handed-over') {
          onHandedOver?.(initial.playerUrl);
        } else if (initial.kind === 'unauthorized') {
          onUnauthorized?.();
          setConnection('Unauthorized');
        } else if (initial.kind === 'failed') {
          setConnection('Unable to connect.');
        } else {
          setServerState(initial.state);
          setConnection('Connected');
          connectEvents();
        }
      } catch {
        if (!cancelled) setConnection('Unable to connect.');
      }
    }

    init();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) clearTimeout(reconnectTimer);
      closeEventSource();
    };
  }, [accessKey, onUnauthorized, onHandedOver, waitingMessage]);

  return { serverState, connection };
}
