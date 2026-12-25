// One round of each game, played from its lobby by the scripted players with the game's own API-suite
// helpers. Each round is sized by its players and needs no word list but the server's own.
import fs from 'node:fs';
import path from 'node:path';
import { expect } from 'vitest';
import type { CategoryClashRoundState } from '@lancade/shared';
import { gameMaster, waitForGame, type EventStream, type GameId, type TestServer } from '../harness/index.js';
import { ROOT_DIR } from '../harness/server.js';
import { takeLetter } from '../games/alphabetRace/helpers.js';
import { CATEGORY_CLASH_GAMES, playRound as playClash, type PlayerWord } from '../games/categoryclashshared/helpers.js';
import { playRound as playDoubleBluff } from '../games/doubleBluff/helpers.js';
import { playOut } from '../games/fiveLetterWord/helpers.js';
import { playTurn } from '../games/lastWordStanding/helpers.js';
import { playRound as playMindMatch } from '../games/mindMatch/helpers.js';
import { everyCategory } from '../games/multicat/helpers.js';
import { tileWord } from '../games/ninedash/helpers.js';
import { waitForLevel, winLevel } from '../games/telepathy/helpers.js';
import { sendAuctionOrders, startExchange } from '../games/tradingExchange/helpers.js';
import { playRound as playUndercover } from '../games/undercoverAgent/helpers.js';

/** How long a round, turn or trading round may last: longer than any takes, so no timer ends one. */
const ROUND_MS = 300_000;

/** What a round is played with: the server, a page's stream for the helpers, and every player in the game. */
export interface Table {
  server: TestServer;
  events: EventStream;
  ids: string[];
}

/** Plays one round of a game, from its lobby. */
type Round = (table: Table) => Promise<void>;

/**
 * Start the chosen game's round as Game Master, on real time: any countdown runs its course.
 * @param server The server.
 */
async function start(server: TestServer): Promise<void> {
  expect((await gameMaster(server, 'start', { durationMs: ROUND_MS })).status).toBe(200);
}

/**
 * A Category Clash round: start it, then give every player's words, finish, and vote none out.
 * @param words The players' words for the round.
 * @returns The round.
 */
function clashRound(words: (round: CategoryClashRoundState, ids: string[]) => PlayerWord[]): Round {
  return async ({ server, events, ids }) => {
    await start(server);
    const { round } = await waitForGame(events, CATEGORY_CLASH_GAMES, ({ round: next }) => next.state === 'active');
    await playClash(server, events, round, ids, words(round, ids));
  };
}

/**
 * A different run of a Nine Dash round's tiles for each player, longest first, so no two give the same word.
 * @param round The round, active.
 * @param ids The players.
 * @returns Each player's word.
 */
function tileWords(round: CategoryClashRoundState, ids: string[]): PlayerWord[] {
  const runs = [9, 8, 7, 6, 5, 4, 3].flatMap((length) => Array.from({ length: 10 - length }, (_, start) => [start, length]));
  return ids.map((id, i) => [id, tileWord(round, runs[i][0], runs[i][1])]);
}

/**
 * Six guesses from the answer list the server's own word lists come from.
 * @returns The guesses.
 */
function sixGuesses(): string[] {
  return JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data', 'words', 'answer-words-5.json'), 'utf-8')).slice(0, 6);
}

/** Each game's round, by game ID. */
export const ROUNDS: Record<GameId, Round> = {
  telepathy: async ({ server, events }) => {
    await start(server);
    await winLevel(server, events, (await waitForLevel(events)).telepathy);
  },
  quickfire: clashRound(everyCategory),
  multicat: clashRound(everyCategory),
  ninedash: clashRound(tileWords),
  lastwordstanding: async ({ server, events, ids }) => {
    await start(server);
    let { match } = await waitForGame(events, 'lastwordstanding', ({ match: next }) => next.state === 'active');
    for (let turn = 0; turn < ids.length; turn++) match = await playTurn(server, events, match, 'accept');
  },
  fiveletterword: async ({ server, events, ids }) => {
    await start(server);
    await waitForGame(events, 'fiveletterword', ({ match }) => match.state === 'active');
    await playOut(server, events, ids, sixGuesses());
  },
  mindmatch: async ({ server, events, ids }) => {
    await playMindMatch(server, events, ids.map((id) => [id, 'same']));
    await waitForGame(events, 'mindmatch', ({ round }) => round.state === 'results');
  },
  alphabetrace: async ({ server, events, ids }) => {
    await start(server);
    let { match } = await waitForGame(events, 'alphabetrace', ({ match: next }) => next.state === 'racing');
    for (const id of ids) match = await takeLetter(server, events, match, id, ids.filter((other) => other !== id));
  },
  undercoveragent: ({ server, events, ids }) => playUndercover(server, events, ids).then(() => {}),
  doublebluff: ({ server, events, ids }) => playDoubleBluff(server, events, ids).then(() => {}),
  tradingexchange: async ({ server, events, ids }) => {
    await startExchange(server, events, ROUND_MS);
    await sendAuctionOrders(server, events, ids.map((id) => [id, 10, 20]));
  },
};

/**
 * Whether the scripted players have a round of a game.
 * @param gameId The game's ID, as the server names it.
 * @returns True for every game the API suite knows.
 */
export function hasRound(gameId: string): gameId is GameId {
  return Object.hasOwn(ROUNDS, gameId);
}
