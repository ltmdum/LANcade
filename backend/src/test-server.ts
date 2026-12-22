import type { Express, Request, Response } from 'express';
import type { ClockResponse, ErrorResponse } from '@lancade/shared';
import { createServer } from './create-server.js';
import { createVirtualClock, type VirtualClock } from './shared/utils/virtual-clock.js';

/** Where the test server's clock starts: 2026-01-01T00:00:00Z. */
const CLOCK_START = Date.UTC(2026, 0, 1);

/**
 * Register `POST /__test/clock`, which moves the virtual clock forward by
 * `advanceMs` and answers with the new time once the timers that fell due,
 * and their broadcasts, have run.
 * @param app Express app to register the route on.
 * @param clock The server's virtual clock.
 */
function registerClockRoute(app: Express, clock: VirtualClock): void {
  app.post('/__test/clock', async (req: Request, res: Response<ClockResponse | ErrorResponse>) => {
    const advanceMs: unknown = req.body?.advanceMs;
    if (typeof advanceMs !== 'number' || !Number.isSafeInteger(advanceMs) || advanceMs < 0) {
      res.status(400).json({ error: 'invalid_request' });
      return;
    }
    await clock.advance(advanceMs);
    res.json({ now: clock.now() });
  });
}

const clock = createVirtualClock(CLOCK_START);

/**
 * The server the API suite runs: the LANcade server on a virtual clock that
 * only `POST /__test/clock` moves.
 */
export const server = createServer({ clock, extraRoutes: (app) => registerClockRoute(app, clock) });
