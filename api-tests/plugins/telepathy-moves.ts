// Telepathy's moves through HTTP, with the cards read from the state.
import { expect } from 'vitest';
import type { GameActionRequest, TelepathyState } from '@lancade/shared';
import { getState, post, type Reply, type TestServer } from '../harness/index.js';

/**
 * The Telepathy hands being played, by player ID.
 * @param server The server, in a Telepathy level.
 * @returns Each player's cards, lowest first.
 */
export async function telepathyHands(server: TestServer): Promise<Record<string, number[]>> {
  return ((await getState(server)) as TelepathyState).telepathy.hands ?? {};
}

/**
 * Place a player's lowest card, as their page does.
 * @param server The server, in a Telepathy level.
 * @param playerId The player.
 * @returns The reply.
 */
function place(server: TestServer, playerId: string): Promise<Reply> {
  const body: GameActionRequest = { key: server.playerKey, playerId, action: { type: 'place' } };
  return post(server, '/api/round/action', body);
}

/**
 * Place a Telepathy card: every player places their lowest card.
 * @param server The server, in a Telepathy level.
 * @param pick Which player places: the one holding the lowest card, which the level
 *   carries on from, or the one whose lowest card is the highest, which loses the level.
 * @returns The player who placed it.
 */
export async function placeCard(server: TestServer, pick: 'lowest' | 'loses'): Promise<string> {
  const lowest = Object.entries(await telepathyHands(server))
    .filter(([, hand]) => hand.length > 0)
    .sort(([, a], [, b]) => a[0] - b[0]);
  const [playerId] = pick === 'lowest' ? lowest[0] : lowest[lowest.length - 1];
  await place(server, playerId);
  return playerId;
}

/**
 * Win the level being played: place every card in play, lowest first.
 * @param server The server, in a Telepathy level.
 */
export async function winLevel(server: TestServer): Promise<void> {
  const cards = Object.entries(await telepathyHands(server))
    .flatMap(([playerId, hand]) => hand.map((card) => ({ card, playerId })))
    .sort((a, b) => a.card - b.card);
  for (const { playerId } of cards) expect((await place(server, playerId)).status).toBe(200);
}
