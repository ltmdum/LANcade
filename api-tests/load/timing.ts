// Timing how long a move takes to reach the other scripted players. Every move is sent from the
// Game Master's process, whose own players watch on their pages, so one clock times both ends.
import type { ServerState } from '@lancade/shared';
import type { EventStream } from '../harness/index.js';

/** How long a scripted player waits for a state: long enough for a game's pre-round countdown. */
export const STATE_WAIT_MS = 10_000;

/** A scripted player's page: who they are, and its event stream. */
export interface Page {
  playerId: string;
  name: string;
  events: EventStream;
}

/** A player's move as it was sent: when, and by whom. */
interface Move {
  sentAt: number;
  playerId: string;
}

/** Hears how long a move took to reach a page, or that it never did (`null`). */
export type ArrivalListener = (page: Page, actorId: string, ms: number | null) => void;

/**
 * The last request sent that could change the state, if it was a player's move.
 */
export class MoveLog {
  private last: Move | null = null;

  /**
   * Note a request as it is sent: a player's move (`POST /api/round/…`), or another change, such
   * as a Game Master's action, whose state the next wait doesn't time. Reads and heartbeats change nothing.
   * @param method The request's method.
   * @param path Its path.
   * @param body Its JSON body: a move's names the player.
   */
  sent(method: string, path: string, body?: object): void {
    if (method === 'GET' || path.startsWith('/api/heartbeat')) return;
    const playerId = (body as { playerId?: string } | undefined)?.playerId;
    this.last = path.startsWith('/api/round/') && playerId ? { sentAt: performance.now(), playerId } : null;
  }

  /**
   * Take the move sent since the last take, if the latest change was one.
   * @returns The move, or null.
   */
  take(): Move | null {
    const move = this.last;
    this.last = null;
    return move;
  }
}

/**
 * An event stream to hand the game helpers: it waits on the first page's stream, and when the
 * wait follows a move, times the state it waits for reaching every page but the mover's.
 * @param pages This process's pages. The first is the one the helpers follow.
 * @param moves The moves sent.
 * @param onArrival Hears each page's time.
 * @returns The stream.
 */
export function timedEvents(pages: Page[], moves: MoveLog, onArrival: ArrivalListener): EventStream {
  const lead = pages[0].events;
  return {
    async waitForState(match, timeoutMs = STATE_WAIT_MS) {
      const move = moves.take();
      const state = await lead.waitForState(match, timeoutMs);
      if (move) await timeArrivals(pages, move, state, match, timeoutMs, onArrival);
      return state;
    },
    waitForHandover: (timeoutMs) => lead.waitForHandover(timeoutMs),
    arrivedAt: (state) => lead.arrivedAt(state),
    close: () => lead.close(),
  };
}

/**
 * Time a move's state reaching each page but the mover's: on the first page, the state the helper
 * waited for; on each other page, the first matching state to arrive after the move was sent.
 * @param pages This process's pages.
 * @param move The move.
 * @param state The state the first page waited for.
 * @param match What the helper waited for.
 * @param timeoutMs How long each page waits.
 * @param onArrival Hears each page's time, or that the state never came.
 */
async function timeArrivals(
  pages: Page[],
  move: Move,
  state: ServerState,
  match: (state: ServerState) => boolean,
  timeoutMs: number,
  onArrival: ArrivalListener,
): Promise<void> {
  const watchers = pages.filter(({ playerId }) => playerId !== move.playerId);
  await Promise.all(watchers.map(async (page) => {
    const { events } = page;
    const arrived = page === pages[0] ? state : await events
      .waitForState((next) => match(next) && events.arrivedAt(next) >= move.sentAt, timeoutMs)
      .catch(() => null);
    onArrival(page, move.playerId, arrived ? events.arrivedAt(arrived) - move.sentAt : null);
  }));
}
