import path from 'path';
import { describe, it, expect } from 'vitest';
import { checkPlayerPage, checkVersion } from '../test-download.js';

const FAKE_SERVER = path.join(import.meta.dirname, 'fixtures', 'fake-server.js');
const HEAD = '7d6aa38c94ff4a3b5839b4cbc311fd856f8c6e7c';

describe("the download test's VERSION check", () => {
  it('accepts the short commit the download was built from and its commit date', () => {
    expect(() => checkVersion('7d6aa38 2026-12-28T15:25:04+11:00\n', HEAD)).not.toThrow();
  });

  it('fails on a VERSION with no time zone, or naming another commit', () => {
    expect(() => checkVersion('7d6aa38 2026-12-28T15:25:04\n', HEAD)).toThrow(/VERSION/);
    expect(() => checkVersion('b5839b4 2026-12-28T15:25:04+11:00\n', HEAD)).toThrow(/b5839b4/);
  });
});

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
