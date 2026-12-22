import { afterEach } from 'vitest';
import { closeEvents } from './events.js';
import { removeFixtureDirs } from './fixtures.js';
import { takeShapes } from './payloads.js';
import { stopServers } from './server.js';

afterEach(async ({ task, expect }) => {
  const shapes = takeShapes();
  closeEvents();
  await stopServers();
  removeFixtureDirs();
  // A case that failed may have stopped short of payloads it reads when it passes.
  if (shapes && task.result?.state !== 'fail') expect(shapes).toMatchSnapshot();
});
