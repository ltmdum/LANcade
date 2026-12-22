import { describe, it, expect, vi, afterEach } from 'vitest';
import { once } from 'events';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Server } from 'http';

/** Where the test server's virtual clock starts: 2026-01-01T00:00:00Z. */
const START = Date.UTC(2026, 0, 1);

/** Time for a case to start a server: whichever case runs first imports the whole backend. */
const SERVER_CASE_TIMEOUT = 30_000;

interface StartedServer {
  server: Server;
  base: string;
  playerKey: string;
  gameMasterKey: string;
}

let running: Server | null = null;

afterEach(async () => {
  running?.closeAllConnections();
  if (running?.listening) await new Promise((resolve) => running?.close(resolve));
  running = null;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
});

/**
 * Start a server entry point on a free loopback port, and read its address
 * and keys from its startup lines, as the API suite does.
 * @param load Imports the entry point, which starts the server.
 * @returns The server, its address and its keys.
 */
async function start(load: () => Promise<{ server: Server }>): Promise<StartedServer> {
  vi.stubEnv('HOST', '127.0.0.1');
  vi.stubEnv('PORT', '0');
  // Its own static folder, so the server is the same whether or not the frontend is built.
  vi.stubEnv('STATIC_DIR', fs.mkdtempSync(path.join(os.tmpdir(), 'static-')));
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const { server } = await load();
  running = server;
  if (!server.listening) await once(server, 'listening');
  const lines = log.mock.calls.map(([line]) => String(line));
  const link = (label: string) => new URL(lines.find((line) => line.startsWith(`${label}: `))!.slice(label.length + 2));
  const playerUrl = link('Player URL');
  return {
    server,
    base: playerUrl.origin,
    playerKey: playerUrl.pathname.split('/').pop()!,
    gameMasterKey: link('Game Master URL').pathname.split('/').pop()!,
  };
}

/**
 * Send a JSON POST.
 * @param url Where to send it.
 * @param body The JSON body.
 * @returns The response.
 */
function post(url: string, body: unknown): Promise<Response> {
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

describe('the test server', () => {
  it('starts its clock at 2026-01-01 and runs due timers before answering POST /__test/clock', async () => {
    const { base, playerKey, gameMasterKey } = await start(() => import('../test-server.js'));
    const state = async () => (await fetch(`${base}/api/state?key=${playerKey}`)).json();
    for (const name of ['Ada', 'Bo']) await post(`${base}/api/players/join`, { key: playerKey, name });
    await post(`${base}/api/game-master/start`, { key: gameMasterKey, durationMs: 60_000 });
    const { pendingStart } = await state();
    expect(pendingStart.startedAt).toBe(START);

    const moved = await post(`${base}/__test/clock`, { advanceMs: pendingStart.startsAt - START });

    expect(await moved.json()).toEqual({ now: pendingStart.startsAt });
    expect(await state()).toMatchObject({ lifecycleStage: 'playing', serverTime: pendingStart.startsAt });
  }, SERVER_CASE_TIMEOUT);

  it('refuses to move the clock by anything but a whole number of milliseconds from zero up', async () => {
    const { base } = await start(() => import('../test-server.js'));

    const moved = await post(`${base}/__test/clock`, { advanceMs: -1 });

    expect(moved.status).toBe(400);
  }, SERVER_CASE_TIMEOUT);
});

describe('the production server', () => {
  it('answers 404 to POST /__test/clock', async () => {
    const { base } = await start(() => import('../server.js'));

    const moved = await post(`${base}/__test/clock`, { advanceMs: 1000 });

    expect(moved.status).toBe(404);
  }, SERVER_CASE_TIMEOUT);
});
