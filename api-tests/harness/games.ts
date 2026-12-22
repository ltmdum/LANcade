import { expect } from 'vitest';
import type {
  AlphabetRaceState, CategoryClashState, DoubleBluffState, FiveLetterWordState, GameState, LastWordStandingState,
  MindMatchState, Refusal, ServerState, TelepathyState, TradingExchangeState, UndercoverAgentState,
} from '@lancade/shared';
import type { EventStream } from './events.js';
import { gameMaster, joinAll, type Reply } from './http.js';
import type { TestServer } from './server.js';

/** Each game's own state, by its ID. */
interface GameStates {
  telepathy: TelepathyState;
  quickfire: CategoryClashState;
  multicat: CategoryClashState;
  ninedash: CategoryClashState;
  lastwordstanding: LastWordStandingState;
  fiveletterword: FiveLetterWordState;
  mindmatch: MindMatchState;
  alphabetrace: AlphabetRaceState;
  undercoveragent: UndercoverAgentState;
  doublebluff: DoubleBluffState;
  tradingexchange: TradingExchangeState;
}

/** A game's ID, as the server names it. */
export type GameId = keyof GameStates;

/** The state while one of the games is chosen: that game's own state, plus the fields the host adds. */
export type StateOf<G extends GameId> = GameStates[G] & Omit<ServerState, keyof GameState>;

/**
 * The IDs a helper was given: one game's, or a family's.
 * @param gameId One ID, or several.
 * @returns The IDs.
 */
function idsOf(gameId: string | readonly string[]): readonly string[] {
  return typeof gameId === 'string' ? [gameId] : gameId;
}

/**
 * A state, typed as the chosen game's own.
 * @param state A state from `GET /api/state` or the event stream.
 * @param gameId The game chosen, or any of a family's.
 * @returns The same state.
 * @throws If another game was chosen.
 */
export function asGame<G extends GameId>(state: ServerState, gameId: G | readonly G[]): StateOf<G> {
  const ids = idsOf(gameId);
  if (!ids.includes(state.game.id)) throw new Error(`The state is ${state.game.id}'s, not ${ids.join(' or ')}'s`);
  return state as unknown as StateOf<G>;
}

/**
 * Wait on a page's event stream for a state of one of the games that matches.
 * @param events The stream.
 * @param gameId The game, or any of a family's.
 * @param match Whether a state, typed as the game's own, is the one to wait for.
 * @param timeoutMs How long to wait; the stream's default when left out.
 * @returns The matching state.
 */
export async function waitForGame<G extends GameId>(
  events: EventStream,
  gameId: G | readonly G[],
  match: (state: StateOf<G>) => boolean,
  timeoutMs?: number,
): Promise<StateOf<G>> {
  const ids = idsOf(gameId);
  const state = await events.waitForState((next) => ids.includes(next.game.id) && match(next as unknown as StateOf<G>), timeoutMs);
  return state as unknown as StateOf<G>;
}

/**
 * Choose a game as Game Master, then join players to it, one after another.
 * @param server The server.
 * @param gameId The game's ID, e.g. `telepathy`.
 * @param names The players' names, in the order they join.
 * @returns Their IDs, in the same order.
 */
export async function joinGame(server: TestServer, gameId: string, names: string[]): Promise<string[]> {
  expect((await gameMaster(server, 'game', { gameId })).status).toBe(200);
  return joinAll(server, names);
}

/**
 * A game's refusal (400), as the round and Game Master routes answer it.
 * @param reason The game's reason.
 * @param fields Anything else it names, such as the word or player that blocked a word.
 * @returns The reply.
 */
export function refusal(reason: string, fields: Record<string, string> = {}): Reply<Refusal> {
  return { status: 400, body: { ok: false, reason, ...fields } };
}
