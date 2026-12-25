import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { fixtureDir, startServer } from '../harness/index.js';
import { EVERY_GAME } from '../plugins/games-config.js';
import { runLoad } from './run.js';

/** A player page linking a script and a style sheet, as the built frontend's does. */
const STATIC_FILES = {
  'index.html': '<!doctype html><script type="module" src="/assets/app.js"></script><link rel="stylesheet" href="/assets/app.css">',
  'assets/app.js': 'console.log("LANcade");',
  'assets/app.css': 'body { margin: 0; }',
};

/**
 * Read a run's CSV.
 * @param csvPath The file.
 * @returns Each row's measure, game and detail.
 */
function rowsOf(csvPath: string): { measure: string; game: string; detail: string }[] {
  const [header, ...lines] = fs.readFileSync(csvPath, 'utf-8').trim().split('\n');
  const columns = header.split(',');
  return lines.map((line) => {
    const cells = line.split(',');
    const cell = (name: string) => cells[columns.indexOf(name)];
    return { measure: cell('measure'), game: cell('game'), detail: cells.slice(columns.indexOf('detail')).join(',') };
  });
}

describe('the scripted players', () => {
  it('play every game the server offers, timing moves, page loads and video starts, into a CSV and its summary', async () => {
    // The test server's clock moves only when a case moves it: the scripted players play on real time.
    const server = await startServer({ OFFLINE_HOST: 'true', STATIC_DIR: fixtureDir(STATIC_FILES) }, 'node backend/dist/server.js');
    const playerUrl = `${server.base}/p/${server.playerKey}`;
    const outDir = fixtureDir({});

    const [players, gameMaster] = await Promise.all([
      runLoad({ playerUrl, players: 2, waitFor: 0, durationMs: 0, outDir, tag: 'P' }),
      runLoad({
        playerUrl, gameMasterUrl: `${server.base}/gm/${server.gameMasterKey}`, players: 3, waitFor: 5, durationMs: 0, outDir, tag: 'G',
      }),
    ]);

    const rows = rowsOf(gameMaster.csvPath);
    expect([...rowsOf(players.csvPath), ...rows].filter(({ measure }) => measure === 'error')).toEqual([]);
    expect(new Set(rows.filter(({ measure }) => measure === 'move').map(({ game }) => game)))
      .toEqual(new Set(EVERY_GAME.map(({ id }) => id)));
    for (const { csvPath } of [players, gameMaster]) {
      expect(rowsOf(csvPath).map(({ measure }) => measure)).toEqual(expect.arrayContaining(['page', 'video']));
    }
    expect(rows.find(({ measure }) => measure === 'page')?.detail).toBe(`/p/${server.playerKey} (3 files)`);
    expect(gameMaster.summary).toMatch(/^Moves reaching another player: \d+, 95th percentile [\d.]+ ms \(at most 250\), maximum [\d.]+ ms \(at most 1000\)/m);
    expect(fs.readFileSync(gameMaster.summaryPath, 'utf-8')).toBe(gameMaster.summary);
  }, 180_000);
});
