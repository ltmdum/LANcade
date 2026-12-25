// A scripted-player run of the 10-phone test (LANcade-beacon#4): up to 5 players on one laptop, against
// any LANcade server by its links. The laptop given the Game Master URL plays every game the server
// offers in turn, making every player's moves and timing them; the others' players stay present and
// load pages and videos between games. Read README.md beside it.
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { GamesResponse, WordReuseSetResponse } from '@lancade/shared';
import { Agent, setGlobalDispatcher } from 'undici';
import { expect } from 'vitest';
import { gameMaster, get, getState, put, runningServer, type TestServer } from '../harness/index.js';
import { takeShapes } from '../harness/payloads.js';
import { joinPlayers, keepPresent, reloadPages, type Player } from './pages.js';
import { Results } from './results.js';
import { ROUNDS } from './rounds.js';
import { MoveLog, STATE_WAIT_MS, timedEvents, type Page } from './timing.js';

/** How long to wait for the other laptops' players, or for the Game Master to move on to the next game. */
const LONG_WAIT_MS = 30 * 60_000;

/**
 * The connections to the server that every request of this process shares, as a phone's browser
 * shares one pool: the 16 the C++ server keeps open from a device, less the 5 event streams a
 * reload closes at once, which the server may not have seen close yet.
 */
const POOL = new Agent({ connections: 16 - 5 });

/** How a run is set up. */
export interface LoadOptions {
  /** The Player URL. */
  playerUrl: string;
  /** The Game Master URL, for the one process that chooses and plays the games. */
  gameMasterUrl?: string;
  /** How many players this process joins: at most 5, the event streams the server allows a device. */
  players: number;
  /** For the Game Master's process: how many players, on every laptop, to wait for before the first game. */
  waitFor: number;
  /** How long to play: the Game Master's process finishes the pass it is on, and the others the game. */
  durationMs: number;
  /** The folder the CSV and summary go in. */
  outDir: string;
  /** Names this process's players (`<tag>-1`…) and files. Unique to each laptop. */
  tag: string;
}

/** What a run wrote. */
export interface LoadResult {
  csvPath: string;
  summaryPath: string;
  summary: string;
}

/** A run under way: its server, its pages, what it records, and when it stops. */
interface Run {
  server: TestServer;
  moves: MoveLog;
  pages: Page[];
  results: Results;
  deadline: number;
}

/**
 * Run the scripted players, then write the summary.
 * @param options The run's setup.
 * @returns Where the CSV and summary are, and the summary.
 */
export async function runLoad(options: LoadOptions): Promise<LoadResult> {
  setGlobalDispatcher(POOL);
  const moves = new MoveLog();
  const server: TestServer = {
    ...runningServer(options.playerUrl, options.gameMasterUrl),
    onRequest: (method, requestPath, body) => moves.sent(method, requestPath, body),
  };
  const file = path.join(options.outDir, `${new Date().toISOString().replaceAll(':', '-')}-${options.tag}`);
  const results = new Results(`${file}.csv`, options.gameMasterUrl ? ['move', 'page', 'video'] : ['page', 'video']);
  const players = await joinPlayers(server, Array.from({ length: options.players }, (_, i) => `${options.tag}-${i + 1}`));
  const stopHeartbeats = keepPresent(server, players);
  const run: Run = { server, moves, pages: [], results, deadline: performance.now() + options.durationMs };
  try {
    // With no page loaded, the run can only report why.
    if (await reload(run, players)) await (options.gameMasterUrl ? playGames(run, options.waitFor) : followGames(run));
  } catch (error) {
    results.add({ measure: 'error', detail: String(error) });
  } finally {
    for (const { events } of run.pages) events.close();
    await stopHeartbeats();
    // Nothing snapshots a run's payload shapes, which would only grow.
    takeShapes();
  }
  return finish(results, file);
}

/**
 * Write the summary beside the CSV.
 * @param results The run's results.
 * @param file The CSV's path, without `.csv`.
 * @returns Where the CSV and summary are, and the summary.
 */
async function finish(results: Results, file: string): Promise<LoadResult> {
  const summaryPath = `${file}-summary.txt`;
  return { csvPath: results.csvPath, summaryPath, summary: await results.close(summaryPath) };
}

/**
 * Reload every page and start the chosen game's video, recording each time, or the error that stopped it.
 * @param run The run.
 * @param pages The pages, or the players before their first load.
 * @param pass The pass through the games, in the Game Master's process.
 * @returns Whether every page reloaded.
 */
async function reload(run: Run, pages: (Player | Page)[], pass?: number): Promise<boolean> {
  try {
    const reloaded = await reloadPages(run.server, pages);
    run.pages = reloaded.pages;
    for (const load of reloaded.loads) run.results.add({ ...load, pass, game: reloaded.gameId });
    if (reloaded.videoHost) run.results.skip('video', `the videos are on ${reloaded.videoHost}; start the server with OFFLINE_HOST=true`);
    return true;
  } catch (error) {
    run.results.add({ measure: 'error', pass, detail: String(error) });
    return false;
  }
}

/**
 * As Game Master, once every laptop's players have joined, play a round of every game the server
 * offers in turn, reloading pages between games, pass after pass until the time is up. A pass in
 * which every game fails ends the run: the server has gone, or refuses the Game Master.
 * @param run The run.
 * @param waitFor How many players to wait for.
 */
async function playGames(run: Run, waitFor: number): Promise<void> {
  const { server, results } = run;
  await run.pages[0].events.waitForState((state) => state.players.length + state.waitingPlayers.length >= waitFor, LONG_WAIT_MS);
  // Each pass plays the same words again.
  const allowRepeats = await put<WordReuseSetResponse>(server, '/api/game-master/word-reuse', { key: server.gameMasterKey, enabled: false });
  expect(allowRepeats.status).toBe(200);
  const { games } = (await get<GamesResponse>(server, `/api/games?key=${server.playerKey}`)).body;
  for (let pass = 1; pass === 1 || performance.now() < run.deadline; pass++) {
    results.add({ measure: 'pass', pass });
    let played = false;
    for (const { id } of games) played = (await playGame(run, id, pass)) || played;
    if (!played) return;
  }
}

/**
 * Choose a game, reload every page, and play a round of it, timing each move.
 * @param run The run.
 * @param gameId The game.
 * @param pass The pass through the games.
 * @returns Whether the round was played.
 */
async function playGame(run: Run, gameId: string, pass: number): Promise<boolean> {
  const { server, results } = run;
  try {
    await chooseGame(server, gameId);
    await reload(run, run.pages, pass);
    const { players } = await getState(server);
    const names = new Map(players.map(({ id, name }) => [id, name]));
    const events = timedEvents(run.pages, run.moves, (page, actorId, ms) => results.add(ms === null
      ? { measure: 'error', pass, game: gameId, player: page.name, detail: `${names.get(actorId)}'s move never arrived` }
      : { measure: 'move', pass, game: gameId, player: page.name, ms, detail: `from ${names.get(actorId)}` }));
    const round = ROUNDS[gameId];
    if (!round) throw new Error(`The scripted players have no round of ${gameId}.`);
    await round({ server, events, ids: [...names.keys()] });
    return true;
  } catch (error) {
    results.add({ measure: 'error', pass, game: gameId, detail: String(error) });
    return false;
  } finally {
    takeShapes();
  }
}

/**
 * Choose a game as Game Master, ending the one before first if it is still under way.
 * @param server The server.
 * @param gameId The game.
 */
async function chooseGame(server: TestServer, gameId: string): Promise<void> {
  let chosen = await gameMaster(server, 'game', { gameId });
  if (chosen.status === 409) {
    await gameMaster(server, 'end');
    chosen = await gameMaster(server, 'game', { gameId });
  }
  expect(chosen.status).toBe(200);
}

/**
 * As players on another laptop, reload every page each time the Game Master moves on from a game
 * played, until the time is up. After an error, such as a stream the server dropped, it waits a
 * while and reloads.
 * @param run The run.
 */
async function followGames(run: Run): Promise<void> {
  do {
    try {
      await nextGame(run.pages[0].events);
    } catch (error) {
      run.results.add({ measure: 'error', detail: String(error) });
      await sleep(STATE_WAIT_MS);
    }
    await reload(run, run.pages);
    takeShapes();
  } while (performance.now() < run.deadline);
}

/**
 * Wait for a game to be played, then for the lobby, where the Game Master sets up the next one.
 * @param events A page's stream.
 */
async function nextGame(events: Page['events']): Promise<void> {
  await events.waitForState((state) => state.lifecycleStage !== 'lobby', LONG_WAIT_MS);
  await events.waitForState((state) => state.lifecycleStage === 'lobby', LONG_WAIT_MS);
}
