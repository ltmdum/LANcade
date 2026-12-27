// The scripted players' pages: joining, staying present, and reloading the page and starting the
// game's demo video, each player at once, as every phone does in the 10-phone test (LANcade-beacon#4).
import { expect } from 'vitest';
import type { CatalogueResponse } from '@lancade/shared';
import { get, getState, join, openEvents, post, type EventStream, type TestServer } from '../harness/index.js';

/** How long a scripted player waits for a state: long enough for a game's pre-round countdown. */
export const STATE_WAIT_MS = 10_000;

/** How often a page says it's still there, as the frontend's heartbeat does. */
const HEARTBEAT_MS = 5000;

/** How much of a video counts as its start (LANcade-beacon#4). */
const VIDEO_START_BYTES = 256 * 1024;

/** A page load or video start, as it was timed. */
export interface Load {
  measure: 'page' | 'video';
  player: string;
  ms: number;
  /** What was loaded: the page with how many files, or the video. */
  detail: string;
}

/** A scripted player, before their page is first loaded. */
export interface Player {
  playerId: string;
  name: string;
}

/** A scripted player's page: who they are, and its event stream. */
export interface Page extends Player {
  events: EventStream;
}

/**
 * Join players, one after another.
 * @param server The server.
 * @param names Their names.
 * @returns The players, whose pages open on the first reload.
 */
export async function joinPlayers(server: TestServer, names: string[]): Promise<Player[]> {
  const players: Player[] = [];
  for (const name of names) players.push({ playerId: (await join(server, name)).playerId, name });
  return players;
}

/**
 * Send each player's heartbeat every few seconds, as their page does, so none shows as offline.
 * @param server The server.
 * @param players The players.
 * @returns Stops the heartbeats, once those already sent are answered.
 */
export function keepPresent(server: TestServer, players: Player[]): () => Promise<void> {
  const sending = new Set<Promise<unknown>>();
  const beat = () => {
    for (const { playerId } of players) {
      const sent = post(server, `/api/heartbeat?key=${server.playerKey}&page=load-${playerId}&playerId=${playerId}`).catch(() => {});
      sending.add(sent);
      void sent.finally(() => sending.delete(sent));
    }
  };
  beat();
  const timer = setInterval(beat, HEARTBEAT_MS);
  return async () => {
    clearInterval(timer);
    await Promise.all(sending);
  };
}

/** What a reload did. */
export interface Reload {
  /** The reloaded pages. */
  pages: Page[];
  /** Each page load and video start, as it was timed. */
  loads: Load[];
  /** The game whose video played. */
  gameId: string;
  /** Where the game's video is when the server doesn't serve it, which isn't timed. */
  videoHost?: string;
}

/**
 * Reload every page at once and time each load, then start the chosen game's demo video on every
 * page at once and time each start, if the server serves it. A reloaded page opens a new event stream.
 * @param server The server.
 * @param pages The pages, or the players before their first load.
 * @returns What the reload did.
 */
export async function reloadPages(server: TestServer, pages: (Player | Page)[]): Promise<Reload> {
  const pageLoads = await allOrClose(pages.map(async ({ playerId, name, ...page }): Promise<[Page, Load]> => {
    if ('events' in page) page.events.close();
    const load = await loadPage(server);
    return [{ playerId, name, events: await reopenStream(server) }, { measure: 'page', player: name, ...load }];
  }));
  const { gameId, video } = await videoOf(server);
  const url = video === undefined ? undefined : new URL(video, server.base);
  const served = url?.origin === new URL(server.base).origin;
  const videoStarts = served ? await Promise.all(pages.map(async ({ name }): Promise<Load> => (
    { measure: 'video', player: name, ms: await startVideo(url), detail: url.pathname }
  ))) : [];
  const loads = [...pageLoads.map(([, load]) => load), ...videoStarts];
  return { pages: pageLoads.map(([page]) => page), loads, gameId, videoHost: served ? undefined : url?.origin };
}

/**
 * Wait for every page's reload. If any fails, close the event streams the others opened before
 * failing with its error: left open, they would count against the device's limit, and refuse
 * every later reload.
 * @param reloads Each page's reload.
 * @returns Each reloaded page, with its load's timing.
 */
async function allOrClose(reloads: Promise<[Page, Load]>[]): Promise<[Page, Load][]> {
  const settled = await Promise.allSettled(reloads);
  const failed = settled.find((outcome) => outcome.status === 'rejected');
  const done = settled.flatMap((outcome) => (outcome.status === 'fulfilled' ? [outcome.value] : []));
  if (failed) {
    for (const [page] of done) page.events.close();
    throw failed.reason;
  }
  return done;
}

/**
 * Load the player page in full: its HTML, then every file it links, all at once.
 * @param server The server.
 * @returns How long it took, and what was loaded.
 */
async function loadPage(server: TestServer): Promise<{ ms: number; detail: string }> {
  const started = performance.now();
  const path = `/p/${server.playerKey}`;
  const html = await get<string>(server, path);
  expect(html.status).toBe(200);
  const files = [...new Set([...html.body.matchAll(/\s(?:src|href)="(\/(?!\/)[^"]*)"/g)].map(([, file]) => file))];
  for (const reply of await Promise.all(files.map((file) => get(server, file)))) expect(reply.status).toBe(200);
  return { ms: performance.now() - started, detail: `${path} (${files.length + 1} files)` };
}

/**
 * Open a page's event stream, trying again while the server still counts the closed one against
 * the device's limit.
 * @param server The server.
 * @returns The stream.
 */
async function reopenStream(server: TestServer): Promise<Page['events']> {
  const deadline = performance.now() + STATE_WAIT_MS;
  for (;;) {
    try {
      return await openEvents(server);
    } catch (error) {
      if (performance.now() > deadline || !/answered (429|503)/.test(String(error))) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
}

/**
 * The chosen game, and its demo video as the catalogue names it.
 * @param server The server.
 * @returns The game's ID, and the video's address, or undefined for a game with none.
 */
async function videoOf(server: TestServer): Promise<{ gameId: string; video?: string }> {
  const gameId = (await getState(server)).game.id;
  const catalogue = await get<CatalogueResponse>(server, `/api/catalogue?key=${server.playerKey}`);
  expect(catalogue.status).toBe(200);
  return { gameId, video: catalogue.body.games.find(({ id }) => id === gameId)?.videoUrl };
}

/**
 * Start a video as a browser does: ask for it from its start, and stop once its first 256 KB,
 * or all of a shorter one, has come.
 * @param url The video's address.
 * @returns How long its start took, in milliseconds.
 */
async function startVideo(url: URL): Promise<number> {
  const started = performance.now();
  const response = await fetch(url, { headers: { Range: 'bytes=0-' } });
  if (![200, 206].includes(response.status)) throw new Error(`${url.pathname} answered ${response.status}`);
  const reader = response.body!.getReader();
  for (let received = 0; received < VIDEO_START_BYTES;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.length;
  }
  const ms = performance.now() - started;
  await reader.cancel();
  return ms;
}
