import type {
  CategoryClashState, EjectPlayerRequest, ErrorResponse, GameActionRequest, JoinPlayerRequest, JoinPlayerResponse,
  OkResponse, SubmitWordRequest, SubmitWordResponse, TelepathyState, WordRefusal,
} from '@lancade/shared';
import {
  gameMaster, getState, join, moveClock, post, startGame, type Reply, type TestServer,
} from '../harness/index.js';

/** How long the game must wait on a player, or a device go without a heartbeat, before they may be ejected. */
export const INACTIVE_AFTER_MS = 15_000;

/** How long timed games wait for late finishes, as the server's default `CLIENT_GRACE_MS` says. */
const CLIENT_GRACE_MS = 5000;

/** The round or turn length the per-game helpers start timed games with. */
const ROUND_MS = 10_000;

/**
 * Join several players, in order.
 * @param server The server.
 * @param names Their names.
 * @returns Their player IDs, in the same order.
 */
export async function joinAll(server: TestServer, names: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const name of names) ids.push((await join(server, name)).playerId);
  return ids;
}

/**
 * Join from a device that may already hold a player ID, as a page does when it
 * rejoins or its player changes their name.
 * @param server The server.
 * @param name The name to join under.
 * @param playerId The ID the device holds.
 * @returns The reply.
 */
export function joinAs(
  server: TestServer, name: string, playerId?: string,
): Promise<Reply<JoinPlayerResponse | ErrorResponse>> {
  const body: JoinPlayerRequest = { key: server.playerKey, name, playerId };
  return post(server, '/api/players/join', body);
}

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
 * Submit a word, or a game's command word, as a player.
 * @param server The server.
 * @param playerId The player.
 * @param word The word.
 * @param category The category it is for, in Category Clash games.
 * @returns The reply.
 */
export function submitWord(
  server: TestServer, playerId: string, word: string, category?: string,
): Promise<Reply<SubmitWordResponse | WordRefusal | ErrorResponse>> {
  const body: SubmitWordRequest = { key: server.playerKey, playerId, word, category };
  return post(server, '/api/round/submit', body);
}

/**
 * The Telepathy hands being played, by player ID.
 * @param server The server, in a Telepathy level.
 * @returns Each player's cards, lowest first.
 */
export async function telepathyHands(server: TestServer): Promise<Record<string, number[]>> {
  return (await getState(server) as TelepathyState).telepathy.hands ?? {};
}

/**
 * Place a Telepathy card: every player places their lowest card.
 * @param server The server, in a Telepathy level.
 * @param pick Which player places: the one holding the lowest card, which the level
 *   carries on from, or the one whose lowest card is the highest, which loses the level.
 */
export async function placeCard(server: TestServer, pick: 'lowest' | 'loses'): Promise<void> {
  const lowest = Object.entries(await telepathyHands(server))
    .filter(([, hand]) => hand.length > 0)
    .sort(([, a], [, b]) => a[0] - b[0]);
  const [playerId] = pick === 'lowest' ? lowest[0] : lowest[lowest.length - 1];
  const body: GameActionRequest = { key: server.playerKey, playerId, action: { type: 'place' } };
  await post(server, '/api/round/action', body);
}

/**
 * Play a Telepathy level and lose it, which takes the game between rounds.
 * @param server The server, whose players have joined.
 */
export async function playLostLevel(server: TestServer): Promise<void> {
  await startGame(server, 'telepathy');
  await placeCard(server, 'loses');
}

/**
 * Play Mind Match to its end, with a winning score of 5: in each of two rounds the
 * first two players submit the same word, for 3 points each, and the third another.
 * The first two share gold, and the third wins bronze.
 * @param server The server, whose three players have joined.
 * @param playerIds The three players.
 */
export async function playMindMatchToTheEnd(server: TestServer, playerIds: string[]): Promise<void> {
  await gameMaster(server, 'game', { gameId: 'mindmatch' });
  await gameMaster(server, 'settings', { settings: { winningScore: 5 } });
  for (let round = 0; round < 2; round++) {
    await gameMaster(server, 'start', { durationMs: 60_000 });
    for (const [i, playerId] of playerIds.entries()) await submitWord(server, playerId, i < 2 ? 'match' : 'other');
  }
}

/**
 * Submit a word every Category Clash game accepts in its round: the round's
 * nine-letter word in Nine Dash, else a word on the round's letter.
 * @param server The server, in a Category Clash round.
 * @param playerId The player.
 */
async function submitRoundWord(server: TestServer, playerId: string): Promise<void> {
  const { round } = await getState(server) as CategoryClashState;
  await submitWord(server, playerId, round.sourceWord ?? `${round.letter}ap`, round.categories[0]);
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
 * Play a Category Clash round in which one player submits a word, then let the
 * vote on it wait on them until they are inactive.
 * @param server The server, whose players have joined.
 * @param gameId The game.
 * @param playerId The player who submits.
 */
async function holdUpVoting(server: TestServer, gameId: string, playerId: string): Promise<void> {
  await startGame(server, gameId, ROUND_MS);
  await submitRoundWord(server, playerId);
  await moveClock(server, ROUND_MS + CLIENT_GRACE_MS + INACTIVE_AFTER_MS);
}
