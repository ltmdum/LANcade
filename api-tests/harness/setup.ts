import { afterEach } from 'vitest';
import { closeEvents } from './events.js';
import { removeFixtureDirs } from './fixtures.js';
import { stopServers } from './server.js';

afterEach(async () => {
  closeEvents();
  await stopServers();
  removeFixtureDirs();
});
