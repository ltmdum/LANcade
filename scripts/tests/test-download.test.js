import path from 'path';
import { describe, it, expect } from 'vitest';
import { checkPlayerPage } from '../test-download.js';

const FAKE_SERVER = path.join(import.meta.dirname, 'fixtures', 'fake-server.js');

describe("the download test's player page check", () => {
  it('fetches the page at the Player URL the server prints, then stops it with SIGTERM', async () => {
    const playerUrl = await checkPlayerPage([process.execPath, FAKE_SERVER, '<div id="root"></div>']);

    expect(playerUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/play\/abc$/);
  });

  it("fails on a page without the app's root", async () => {
    await expect(checkPlayerPage([process.execPath, FAKE_SERVER, 'Not found'])).rejects.toThrow(
      /has no <div id="root">/,
    );
  });
});
