import type { EjectPlayerRequest, ErrorResponse, OkResponse } from '@lancade/shared';
import {
  CLIENT_GRACE_MS, INACTIVE_AFTER_MS, asGame, gameMaster, getState, moveClock, startGame, submitWord, type Reply,
  type TestServer,
} from '../harness/index.js';
import { CATEGORY_CLASH_GAMES, giveWords } from '../games/categoryclashshared/helpers.js';
import { shortenGame } from '../games/mindMatch/helpers.js';
import { levelOf, losingPlacer, placeCard } from '../games/telepathy/helpers.js';

/** The round or turn length the per-game helpers start timed games with. */
const ROUND_MS = 10_000;

/**
 * Eject a player or waiting player, as the Game Master.
 * @param server The server.
 * @param playerId Who to eject.
 * @returns The reply.
 */
export function eject(server: TestServer, playerId: string): Promise<Reply<OkResponse | ErrorResponse>> {
  const body: Omit<EjectPlayerRequest, 'key'> = { playerId };
  return gameMaster(server, 'eject', body);
}

/**
 * Play a Telepathy level and lose it, which takes the game between rounds.
 * @param server The server, whose players have joined.
 */
export async function playLostLevel(server: TestServer): Promise<void> {
  await startGame(server, 'telepathy');
  await placeCard(server, losingPlacer(await levelOf(server)));
}

/**
 * Play a short game of Mind Match to its end: in each of two rounds the first two players
 * submit the same word, for 3 points each, and the third another. The first two share gold,
 * and the third wins bronze.
 * @param server The server, whose three players have joined.
 * @param playerIds The three players.
 */
export async function playMindMatchToTheEnd(server: TestServer, playerIds: string[]): Promise<void> {
  await gameMaster(server, 'game', { gameId: 'mindmatch' });
  await shortenGame(server);
  for (let round = 0; round < 2; round++) {
    await gameMaster(server, 'start', { durationMs: 60_000 });
    for (const [i, playerId] of playerIds.entries()) await submitWord(server, playerId, i < 2 ? 'match' : 'other');
  }
}

/**
 * Give a word every Category Clash game accepts in its round: the round's
 * nine-letter word in Nine Dash, else a word on the round's letter.
 * @param server The server, in a Category Clash round.
 * @param playerId The player.
 */
async function giveRoundWord(server: TestServer, playerId: string): Promise<void> {
  const { round } = asGame(await getState(server), CATEGORY_CLASH_GAMES);
  await giveWords(server, [[playerId, round.sourceWord ?? `${round.letter}ap`, round.categories[0]]]);
}

/**
 * Bring a game, with as few players as it needs, to where the Game Master may
 * eject any of them while the game is underway: each is holding up a round,
 * or offline between rounds. Alphabet Race and 5 Letter Word never wait on
 * anyone and have no stage between rounds, so nobody is ejected from them mid-game.
 */
export const HOLD_UPS: Record<string, (server: TestServer, playerIds: string[]) => Promise<void>> = {
  telepathy: async (server) => {
    await playLostLevel(server);
    await moveClock(server, INACTIVE_AFTER_MS);
  },
  quickfire: (server, playerIds) => holdUpVoting(server, 'quickfire', playerIds[0]),
  multicat: (server, playerIds) => holdUpVoting(server, 'multicat', playerIds[0]),
  ninedash: (server, playerIds) => holdUpVoting(server, 'ninedash', playerIds[0]),
  lastwordstanding: async (server, playerIds) => {
    // Everyone times out in turn, so all are revived and the game waits for them to be ready.
    await startGame(server, 'lastwordstanding', ROUND_MS);
    await moveClock(server, playerIds.length * ROUND_MS + INACTIVE_AFTER_MS);
  },
  mindmatch: (server) => holdUpStart(server, 'mindmatch'),
  undercoveragent: (server) => holdUpStart(server, 'undercoveragent'),
  doublebluff: (server) => holdUpStart(server, 'doublebluff'),
  tradingexchange: (server) => holdUpStart(server, 'tradingexchange'),
};

/**
 * Start a game that waits on every player from the start, and wait until they are all inactive.
 * @param server The server, whose players have joined.
 * @param gameId The game.
 */
async function holdUpStart(server: TestServer, gameId: string): Promise<void> {
  await startGame(server, gameId);
  await moveClock(server, INACTIVE_AFTER_MS);
}

/**
 * Play a Category Clash round in which one player gives a word, then let the
 * vote on it wait on them until they are inactive.
 * @param server The server, whose players have joined.
 * @param gameId The game.
 * @param playerId The player who gives the word.
 */
async function holdUpVoting(server: TestServer, gameId: string, playerId: string): Promise<void> {
  await startGame(server, gameId, ROUND_MS);
  await giveRoundWord(server, playerId);
  await moveClock(server, ROUND_MS + CLIENT_GRACE_MS + INACTIVE_AFTER_MS);
}
