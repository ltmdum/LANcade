// The JSON bodies of every route and event. The C++ server mirrors these types.
import type { GameCatalogueEntry, GameInfo, GuessResult } from './types.js';

// Bodies many routes share

/** A request's access key: in its JSON body, as here, or in the `key` query parameter. */
export interface KeyedRequest {
  /** The player or Game Master key from the invite link. */
  key: string;
}

/** Done, with nothing more to say. */
export interface OkResponse {
  ok: true;
}

/** A refused request: a code saying what was wrong, such as `unauthorized` or `not_a_player`. */
export interface ErrorResponse {
  error: string;
}

/** A retired Game Master key was used (410). */
export interface HandedOverResponse extends ErrorResponse {
  /** The player link to go to instead, naming the new Game Master. */
  playerUrl: string;
}

/** A second Game Master page tried to connect (409). */
export interface GameMasterConflictResponse extends ErrorResponse {
  /** A sentence saying so. */
  message: string;
}

/** What a route that checks the key refuses with: 401 and 429 `ErrorResponse`, 410 `HandedOverResponse`. */
export type AccessRefusal = ErrorResponse | HandedOverResponse;

/** The game refused the request (400), saying why. */
export interface Refusal {
  ok: false;
  reason: string;
}

/** A game's answer to most requests. */
export type GameReply = OkResponse | Refusal;

// Session routes

/** `GET /api/games`. */
export interface GamesResponse {
  selectedGameId: string;
  games: GameInfo[];
}

/** `POST /api/players/join`: join, or rename this device's player. */
export interface JoinPlayerRequest extends KeyedRequest {
  name: string;
  /** The player ID this device holds, or null to join as someone new. */
  playerId?: string | null;
}

/** `POST /api/players/join` 200. */
export interface JoinPlayerResponse {
  playerId: string;
  name: string;
  /** Whether they wait for the round being played to end before joining. */
  waiting: boolean;
}

/** `GET /api/catalogue`, and the C interface's `lancade_catalogue()`. */
export interface CatalogueResponse {
  games: GameCatalogueEntry[];
}

/** `POST /api/takeover/request`: a current player asks to take over as Game Master. */
export interface TakeoverAskRequest extends KeyedRequest {
  playerId: string;
}

/** `POST /api/takeover/request` 200. */
export interface TakeoverAskResponse {
  /** Swapped for the Game Master key once the request is granted. */
  token: string;
}

/** `POST /api/takeover/answer`: the Game Master answers a request to take over. */
export interface TakeoverAnswerRequest extends KeyedRequest {
  accept: boolean;
}

/** `POST /api/takeover/claim`: swap a granted request's token for the Game Master key. */
export interface TakeoverClaimRequest extends KeyedRequest {
  token: string;
}

/** `POST /api/takeover/claim` 200. */
export interface TakeoverClaimResponse {
  /** The new Game Master key. */
  key: string;
}

/** The `handover` event, sent to the Game Master's page as another player takes over. */
export interface HandoverEvent {
  /** The player link to go to instead, naming the new Game Master. */
  playerUrl: string;
}

// Round routes

/** A request a player, or the Game Master, makes during a game. */
export interface PlayerRequest extends KeyedRequest {
  playerId: string;
}

/** `POST /api/round/submit`: a word, or a game's command word such as `READY` or `REVEAL`. */
export interface SubmitWordRequest extends PlayerRequest {
  word: string;
  /** Multicat: the category the word is for. */
  category?: string;
}

/** A word or command word a game accepted, as the game reports it. */
export interface WordAccepted {
  ok: true;
  accepted?: true;
  /** Undercover Agent and Double Bluff, on `REVEAL`: the player's role. */
  role?: 'undercover' | 'civilian';
  /** 5 Letter Word: how the guess scored. */
  result?: GuessResult;
}

/** `POST /api/round/submit` 200. */
export interface SubmitWordResponse extends WordAccepted {
  accepted: true;
}

/** A word the game refused (400), with the word that blocked it for some reasons. */
export interface WordRefusal extends Refusal {
  /** `duplicate`: who already has the word. */
  blockedByName?: string;
  /** `already_used_by_self` and `used_in_previous_game`: the word, lower case. */
  blockedWord?: string;
  /** Multicat's `already_used_by_self`: the category the word was used for. */
  blockedCategory?: string;
}

/** A game's answer to a word. */
export type WordReply = WordAccepted | WordRefusal;

/** `POST /api/round/finish`: a player has finished the round. */
export interface FinishRoundRequest extends PlayerRequest {
  roundId: number;
}

/** `POST /api/round/votes`: one of three ballots, depending on the game. */
export type SubmitVotesRequest = PlayerRequest & (
  /** Category Clash: the IDs of the words voted out. */
  | { downvotedWordIds: string[] }
  /** Accept or reject the word being voted on. */
  | { decision: 'accept' | 'reject' }
  /** Undercover Agent and Double Bluff: who the player thinks is the agent. */
  | { votes: { targetPlayerId: string } }
);

/** `POST /api/round/action`: a game's own action, such as `{ type: 'place' }`. */
export interface GameActionRequest extends PlayerRequest {
  action: { type: string; [field: string]: unknown };
}

// Game Master routes

/** `POST /api/game-master/start`. */
export interface StartRoundRequest extends KeyedRequest {
  durationMs: number;
}

/** `POST /api/game-master/category`: choose one, choose several, pick at random, or add one. */
export type CategoryRequest = KeyedRequest & (
  | { category: string }
  | { categories: string[] }
  | { random: true; count?: number }
  | { addCustom: string }
);

/** `POST /api/game-master/category` 200, for a game with one category. */
export interface CategoryChosen {
  ok: true;
  category: string;
}

/** `POST /api/game-master/category` 200, for a game with several categories. */
export interface CategoriesChosen {
  ok: true;
  categories: string[];
}

/** `POST /api/game-master/game`. */
export interface SelectGameRequest extends KeyedRequest {
  gameId: string;
}

/** `POST /api/game-master/game` 200. */
export interface SelectGameResponse {
  ok: true;
  selectedGameId: string;
}

/** `POST /api/game-master/eject`. */
export interface EjectPlayerRequest extends KeyedRequest {
  playerId: string;
}

/** `POST /api/game-master/settings`: the game's own settings, such as a round's length. */
export interface GameSettingsRequest extends KeyedRequest {
  settings: Record<string, number>;
}

/** `GET /api/game-master/word-reuse`: whether words from previous games may be used again. */
export interface WordReuseResponse {
  enabled: boolean;
}

/** `PUT /api/game-master/word-reuse`. */
export interface WordReuseRequest extends KeyedRequest {
  enabled: boolean;
}

/** `PUT /api/game-master/word-reuse` 200. */
export interface WordReuseSetResponse {
  ok: true;
  enabled: boolean;
}

// The test server's clock

/** `POST /__test/clock`, on the test server only. */
export interface ClockRequest {
  advanceMs: number;
}

/** `POST /__test/clock` 200. */
export interface ClockResponse {
  /** The clock's new time, in milliseconds since 1970. */
  now: number;
}
