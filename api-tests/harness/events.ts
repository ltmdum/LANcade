import type { HandoverEvent, ServerState } from '@lancade/shared';
import { readReply } from './http.js';
import { recordEvent, recordReply } from './payloads.js';
import type { TestServer } from './server.js';
import { WAIT_MS } from './timings.js';

/** One event from the stream: its name and its parsed data. */
interface ServerEvent {
  name: string;
  data: unknown;
}

/**
 * A page's event stream (`GET /api/events`). Every event is kept, in order, and
 * each wait moves past the events it looked at, so a later wait sees only newer ones.
 */
export interface EventStream {
  /**
   * Wait for a `state` event that matches, starting with the oldest not yet waited past.
   * @param match Whether a state is the one to wait for.
   * @param timeoutMs How long to wait.
   * @returns The matching state.
   */
  waitForState(match: (state: ServerState) => boolean, timeoutMs?: number): Promise<ServerState>;
  /**
   * Wait for the `handover` event the Game Master's page gets when a player takes over.
   * @param timeoutMs How long to wait.
   * @returns The handover.
   */
  waitForHandover(timeoutMs?: number): Promise<HandoverEvent>;
  /**
   * When a state from this stream arrived, as `performance.now()` read it then.
   * @param state A state the stream sent, waited for or not.
   * @returns The time.
   */
  arrivedAt(state: ServerState): number;
  /** Close the stream, as a page does when it leaves. */
  close(): void;
}

/** The streams opened in the current test, closed after it. */
const open = new Set<AbortController>();

/**
 * Open an event stream, as a page does.
 * @param server The server.
 * @param options The key (the player key by default), and the page's id, which a Game Master page sends.
 * @returns The open stream.
 */
export async function openEvents(server: TestServer, options: { key?: string; page?: string } = {}): Promise<EventStream> {
  const query = new URLSearchParams({ key: options.key ?? server.playerKey });
  if (options.page) query.set('page', options.page);
  const controller = new AbortController();
  const path = `/api/events?${query}`;
  const response = await fetch(`${server.base}${path}`, { signal: controller.signal });
  if (response.status !== 200) {
    const reply = await readReply('GET', path, response);
    throw new Error(`GET /api/events answered ${reply.status}: ${JSON.stringify(reply.body)}`);
  }
  recordReply('GET', path, response);
  open.add(controller);
  const events = readEvents(response.body!);
  return {
    waitForState: (match, timeoutMs = WAIT_MS) => events.waitFor('state', match, timeoutMs),
    waitForHandover: (timeoutMs = WAIT_MS) => events.waitFor('handover', () => true, timeoutMs),
    arrivedAt: (state) => events.arrivedAt(state),
    close: () => {
      controller.abort();
      open.delete(controller);
    },
  };
}

/**
 * Close every stream the test opened.
 */
export function closeEvents(): void {
  for (const controller of open) controller.abort();
  open.clear();
}

/**
 * Keep every event a stream sends, with when it arrived, and wait for ones that match.
 * @param body The stream's body.
 * @returns A wait for the next matching event of a name, and when an event arrived.
 */
function readEvents(body: ReadableStream<Uint8Array>) {
  const events: ServerEvent[] = [];
  const arrivals = new WeakMap<object, number>();
  let cursor = 0;
  let ended = false;
  let wake: (() => void) | null = null;

  /**
   * Read the stream to its end, keeping each event and waking the wait.
   */
  async function read(): Promise<void> {
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      for await (const chunk of body) {
        buffer += decoder.decode(chunk, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop()!;
        const arrived = blocks.flatMap(parseEvent);
        const now = performance.now();
        for (const { data } of arrived) if (typeof data === 'object' && data) arrivals.set(data, now);
        events.push(...arrived);
        wake?.();
      }
    } catch {
      // Closed by the test, or the server stopped.
    }
    ended = true;
    wake?.();
  }
  void read();

  /**
   * Wait until another event arrives or the stream ends.
   * @param ms How long to wait.
   * @param timedOut The error to throw if nothing arrives.
   */
  function nextEvent(ms: number, timedOut: () => Error): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        wake = null;
        reject(timedOut());
      }, ms);
      wake = () => {
        clearTimeout(timer);
        wake = null;
        resolve();
      };
    });
  }

  return {
    arrivedAt(data: object): number {
      const time = arrivals.get(data);
      if (time === undefined) throw new Error('The state did not come from this event stream.');
      return time;
    },
    async waitFor<T>(name: string, match: (data: T) => boolean, timeoutMs: number): Promise<T> {
      const deadline = Date.now() + timeoutMs;
      let last: unknown = null;
      for (;;) {
        for (; cursor < events.length; cursor++) {
          const event = events[cursor];
          recordEvent(event.name, event.data);
          if (event.name !== name) continue;
          last = event.data;
          if (match(last as T)) {
            cursor++;
            return last as T;
          }
        }
        if (ended) throw new Error(`The event stream ended with no matching ${name} event. The last: ${JSON.stringify(last)}`);
        await nextEvent(deadline - Date.now(), () => new Error(
          `No ${name} event matched within ${timeoutMs} ms. The last: ${JSON.stringify(last)}`,
        ));
      }
    },
  };
}

/**
 * Parse one block of the stream: an event, or a comment such as `:heartbeat`.
 * @param block The block's lines.
 * @returns The event, or nothing for a comment or blank block.
 */
function parseEvent(block: string): ServerEvent[] {
  let name = 'message';
  const data: string[] = [];
  for (const line of block.split('\n')) {
    if (line.startsWith('event: ')) name = line.slice('event: '.length);
    else if (line.startsWith('data: ')) data.push(line.slice('data: '.length));
  }
  return data.length > 0 ? [{ name, data: JSON.parse(data.join('\n')) }] : [];
}
