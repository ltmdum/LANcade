import fs from 'node:fs';
import net from 'node:net';
import { afterEach, describe, it, expect } from 'vitest';
import { fixtureDir, REAL_TIME_SERVER, startServer, type TestServer } from '../harness/index.js';
import { EVERY_GAME, gamesConfig } from '../plugins/games-config.js';
import { runLoad } from './run.js';

/** A player page linking an icon, a script and a style sheet, as the built frontend's does. */
const STATIC_FILES = {
  'index.html': '<!doctype html><link rel="icon" href="/favicon.png"><script type="module" src="/assets/app.js"></script>'
    + '<link rel="stylesheet" href="/assets/app.css">',
  'favicon.png': 'PNG',
  'assets/app.js': 'console.log("LANcade");',
  'assets/app.css': 'body { margin: 0; }',
};

/**
 * Start the desktop program serving `STATIC_FILES`: the scripted players play on real time, and the
 * test host's clock moves only when a case moves it.
 * @param env The rest of its environment.
 * @returns The server.
 */
function startRealTimeServer(env: Record<string, string>): Promise<TestServer> {
  return startServer({ STATIC_DIR: fixtureDir(STATIC_FILES), ...env }, REAL_TIME_SERVER);
}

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

/** The most connections the C++ server keeps open from one device (`kDeviceConnectionLimit`). */
const DEVICE_CONNECTION_LIMIT = 16;

/** The proxies the test started, closed after it. */
const proxies = new Set<net.Server>();

afterEach(() => {
  for (const proxy of proxies) proxy.close();
  proxies.clear();
});

/**
 * A loopback proxy to a server that counts the connections open through it, as the C++ server
 * counts a device's.
 * @param base The server's address.
 * @param dropPage The player page request, counted from 1, whose connection it drops, as a flaky
 *   Wi-Fi link does.
 * @returns The proxy's address, and the most connections it has had open at once.
 */
async function countingProxy(base: string, dropPage?: number): Promise<{ base: string; most: () => number }> {
  const { hostname, port } = new URL(base);
  let open = 0;
  let most = 0;
  let pages = 0;
  const proxy = net.createServer((client) => {
    most = Math.max(most, ++open);
    const server = net.connect(Number(port), hostname);
    client.on('data', (data: Buffer) => {
      const before = pages;
      pages += data.toString().match(/GET \/p\//g)?.length ?? 0;
      if (dropPage !== undefined && before < dropPage && pages >= dropPage) client.destroy();
    });
    client.pipe(server).pipe(client);
    client.once('close', () => { open--; server.destroy(); });
    server.once('close', () => client.destroy());
    client.on('error', () => {});
    server.on('error', () => {});
  });
  proxies.add(proxy);
  await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
  return { base: `http://127.0.0.1:${(proxy.address() as net.AddressInfo).port}`, most: () => most };
}

describe('the scripted players', () => {
  it('play every game the server offers, timing moves, page loads and video starts, into a CSV and its summary', async () => {
    const server = await startRealTimeServer({ OFFLINE_HOST: 'true' });
    // Both runs share this process, and so its connections, as one laptop's 5 players do.
    const proxy = await countingProxy(server.base);
    const playerUrl = `${proxy.base}/p/${server.playerKey}`;
    const outDir = fixtureDir({});

    const [players, gameMaster] = await Promise.all([
      runLoad({ playerUrl, players: 2, waitFor: 0, durationMs: 0, outDir, tag: 'P' }),
      runLoad({
        playerUrl, gameMasterUrl: `${proxy.base}/gm/${server.gameMasterKey}`, players: 3, waitFor: 5, durationMs: 0, outDir, tag: 'G',
      }),
    ]);

    const rows = rowsOf(gameMaster.csvPath);
    expect([...rowsOf(players.csvPath), ...rows].filter(({ measure }) => measure === 'error')).toEqual([]);
    expect(new Set(rows.filter(({ measure }) => measure === 'move').map(({ game }) => game)))
      .toEqual(new Set(EVERY_GAME.map(({ id }) => id)));
    for (const { csvPath } of [players, gameMaster]) {
      expect(rowsOf(csvPath).map(({ measure }) => measure)).toEqual(expect.arrayContaining(['page', 'video']));
    }
    expect(rows.find(({ measure }) => measure === 'page')?.detail).toBe(`/p/${server.playerKey} (4 files)`);
    expect(gameMaster.summary).toMatch(/^Moves reaching another player: \d+, 95th percentile [\d.]+ ms \(at most 250\), maximum [\d.]+ ms \(at most 1000\)/m);
    expect(fs.readFileSync(gameMaster.summaryPath, 'utf-8')).toBe(gameMaster.summary);
    expect(proxy.most()).toBeLessThanOrEqual(DEVICE_CONNECTION_LIMIT);
  }, 180_000);

  it('carry on after a page load fails, leaving no event stream open, and say why it failed', async () => {
    const server = await startRealTimeServer({ OFFLINE_HOST: 'true' });
    // The first game's reload is pages 5 to 8: the 6th fails while the other 3 open new streams, which
    // with the 4 the next reload opens would pass the 5 the server allows a device.
    const proxy = await countingProxy(server.base, 6);

    const { csvPath } = await runLoad({
      playerUrl: `${proxy.base}/p/${server.playerKey}`, gameMasterUrl: `${proxy.base}/gm/${server.gameMasterKey}`,
      players: 4, waitFor: 4, durationMs: 0, outDir: fixtureDir({}), tag: 'G',
    });

    const rows = rowsOf(csvPath);
    const errors = rows.filter(({ measure }) => measure === 'error').map(({ detail }) => detail);
    expect(errors[0]).toMatch(/^"?TypeError: fetch failed \(.+\)/);
    expect(errors.filter((detail) => detail.includes('429'))).toEqual([]);
    expect(rows.some(({ measure, game }) => measure === 'move' && game === EVERY_GAME.at(-1)?.id)).toBe(true);
  }, 180_000);

  it('time no video the server under test does not serve, and say so in the summary', async () => {
    // Without OFFLINE_HOST, the catalogue's videos are on GitHub Pages.
    const config = gamesConfig({ games: [{ id: 'telepathy' }] });
    const server = await startRealTimeServer({ GAMES_CONFIG_PATH: config });

    const { csvPath, summary } = await runLoad({
      playerUrl: `${server.base}/p/${server.playerKey}`, gameMasterUrl: `${server.base}/gm/${server.gameMasterKey}`,
      players: 2, waitFor: 2, durationMs: 0, outDir: fixtureDir({}), tag: 'G',
    });

    expect(rowsOf(csvPath).filter(({ measure }) => measure === 'video')).toEqual([]);
    expect(summary).toMatch(/^Video starts \(first 256 KB\): skipped: .*OFFLINE_HOST/m);
    expect(summary).toMatch(/^Verdict: pass$/m);
  }, 60_000);
});
