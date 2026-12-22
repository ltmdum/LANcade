import type {
  ErrorResponse, OkResponse, TakeoverAnswerRequest, TakeoverAskRequest, TakeoverAskResponse, TakeoverClaimRequest,
  TakeoverClaimResponse,
} from '@lancade/shared';
import { moveClock, post, type Reply, type TestServer } from '../harness/index.js';

/** How long the Game Master must have been away before players may ask to take over. */
export const TAKEOVER_AFTER_MS = 20_000;

/** How long a device may go without a heartbeat before it counts as gone. */
export const OFFLINE_AFTER_MS = 15_000;

/** How long a wait for the server to notice something lasts, in real milliseconds. */
const WAIT_MS = 2000;

/**
 * Send a heartbeat from a Game Master page, as the page does every few seconds.
 * @param server The server.
 * @param page The page's id.
 * @param playerId The player the Game Master plays as, if any.
 * @param key The Game Master key; the one the server started with by default.
 */
export async function gameMasterHeartbeat(
  server: TestServer, page: string, playerId?: string, key = server.gameMasterKey,
): Promise<void> {
  const player = playerId ? `&playerId=${playerId}` : '';
  await post(server, `/api/heartbeat?key=${key}&page=${page}${player}`);
}

/**
 * Have the Game Master's page send a heartbeat, then stay away long enough for
 * players to ask to take over.
 * @param server The server.
 */
export async function gameMasterAway(server: TestServer): Promise<void> {
  await gameMasterHeartbeat(server, 'page-1');
  await moveClock(server, TAKEOVER_AFTER_MS);
}

/**
 * Ask to take over as Game Master, as a player.
 * @param server The server.
 * @param playerId Who asks.
 * @returns The claim token, or why not.
 */
export function askToTakeOver(server: TestServer, playerId: string): Promise<Reply<TakeoverAskResponse | ErrorResponse>> {
  const body: TakeoverAskRequest = { key: server.playerKey, playerId };
  return post(server, '/api/takeover/request', body);
}

/**
 * Answer the request to take over, as the Game Master.
 * @param server The server.
 * @param accept Whether to hand over.
 * @param key The key to answer with; the Game Master key the server started with by default.
 * @returns The reply.
 */
export function answerTakeOver(
  server: TestServer, accept: boolean, key = server.gameMasterKey,
): Promise<Reply<OkResponse | ErrorResponse>> {
  const body: TakeoverAnswerRequest = { key, accept };
  return post(server, '/api/takeover/answer', body);
}

/**
 * Swap a claim token for the Game Master key, as the player who asked.
 * @param server The server.
 * @param token The token the request returned.
 * @returns The new Game Master key, or why not.
 */
export function claimGameMaster(server: TestServer, token: string): Promise<Reply<TakeoverClaimResponse | ErrorResponse>> {
  const body: TakeoverClaimRequest = { key: server.playerKey, token };
  return post(server, '/api/takeover/claim', body);
}

/**
 * Take over as Game Master straight away, as the first player may when no Game
 * Master has connected (`FIRST_PLAYER_GAME_MASTER=true`).
 * @param server The server.
 * @param playerId The player taking over.
 * @returns The new Game Master key.
 */
export async function becomeGameMaster(server: TestServer, playerId: string): Promise<string> {
  const ask = await askToTakeOver(server, playerId);
  const claim = await claimGameMaster(server, (ask.body as TakeoverAskResponse).token);
  return (claim.body as TakeoverClaimResponse).key;
}

/**
 * Wait until the server has seen a Game Master page's event stream close, so
 * another page may connect. It asks without recording replies, which vary with
 * how soon the server notices.
 * @param server The server.
 * @param page The page that waits to connect.
 */
export async function untilGameMasterSlotFree(server: TestServer, page: string): Promise<void> {
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const response = await fetch(`${server.base}/api/state?key=${server.gameMasterKey}&page=${page}`);
    await response.arrayBuffer();
    if (response.status !== 409) return;
    if (Date.now() > deadline) throw new Error(`The Game Master slot stayed taken for ${WAIT_MS} ms.`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}
