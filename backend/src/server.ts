import { createServer } from './create-server.js';
import { realClock } from './shared/utils/clock.js';

/** The LANcade server, on the real clock. */
export const server = createServer({ clock: realClock });
