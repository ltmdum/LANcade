import type {
  CatalogueResponse,
  CategoriesChosen,
  CategoryChosen,
  CategoryRequest,
  EjectPlayerRequest,
  ErrorResponse,
  FinishRoundRequest,
  GameActionRequest,
  GameSettingsRequest,
  JoinPlayerRequest,
  JoinPlayerResponse,
  KeyedRequest,
  OkResponse,
  PlayerRequest,
  Refusal,
  SelectGameRequest,
  SelectGameResponse,
  StartRoundRequest,
  SubmitVotesRequest,
  SubmitWordRequest,
  SubmitWordResponse,
  TakeoverAnswerRequest,
  TakeoverAskRequest,
  TakeoverAskResponse,
  TakeoverClaimRequest,
  TakeoverClaimResponse,
  WordRefusal,
  WordReuseRequest,
  WordReuseResponse,
  WordReuseSetResponse,
} from '@lancade/shared';
import { PAGE_ID } from './pageId';

/** What the server answered: whether it succeeded, the response, and its parsed body. */
export type ApiReply<Success, Failure = ErrorResponse> =
  | { ok: true; response: Response; data: Success }
  | { ok: false; response: Response; data: Failure };

/** What a game route answers with: the game's own refusal, or an error code. */
type GameFailure = Refusal | ErrorResponse;

/**
 * Read a response's JSON body, typed by whether the request succeeded.
 * @param response The server's response.
 * @returns The reply.
 */
async function readReply<Success, Failure>(response: Response): Promise<ApiReply<Success, Failure>> {
  const data = await response.json();
  return response.ok ? { ok: true, response, data } : { ok: false, response, data };
}

/**
 * Send a JSON body to an endpoint.
 * @param url Endpoint path.
 * @param body JSON body.
 * @param method HTTP method.
 * @returns The reply.
 */
async function sendJson<Body extends KeyedRequest, Success, Failure = ErrorResponse>(
  url: string,
  body: Body,
  method = 'POST',
): Promise<ApiReply<Success, Failure>> {
  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return readReply(response);
}

/**
 * Join as a player and get an assigned id.
 * @param name Player name.
 * @param playerId Existing player id or null.
 * @param key Access key from the invite URL.
 * @returns The reply.
 */
export function joinPlayer(name: string, playerId: string | null, key: string) {
  return sendJson<JoinPlayerRequest, JoinPlayerResponse>('/api/players/join', { name: name.trim(), playerId, key });
}

/**
 * Select a game as Game Master.
 * @param gameId Game identifier.
 * @param key Game Master access key.
 * @returns The reply.
 */
export function selectGame(gameId: string, key: string) {
  return sendJson<SelectGameRequest, SelectGameResponse>('/api/game-master/game', { gameId, key });
}

/**
 * Choose, pick or add categories as Game Master.
 * @param body What to do, with the Game Master access key.
 * @returns The reply.
 */
function chooseCategory(body: CategoryRequest) {
  return sendJson<CategoryRequest, CategoryChosen | CategoriesChosen, GameFailure>('/api/game-master/category', body);
}

/**
 * Select a category as Game Master.
 * @param category Category name.
 * @param key Game Master access key.
 * @returns The reply.
 */
export function selectCategory(category: string, key: string) {
  return chooseCategory({ category, key });
}

/**
 * Select random categories as Game Master.
 * @param key Game Master access key.
 * @param count Optional number of categories to select.
 * @returns The reply.
 */
export function selectRandomCategory(key: string, count?: number) {
  return chooseCategory({ random: true, count, key });
}

/**
 * Select multiple categories as Game Master.
 * @param categories Categories to select.
 * @param key Game Master access key.
 * @returns The reply.
 */
export function selectCategories(categories: string[], key: string) {
  return chooseCategory({ categories, key });
}

/**
 * Add a custom category as Game Master.
 * @param category Category name to add.
 * @param key Game Master access key.
 * @returns The reply.
 */
export function addCustomCategory(category: string, key: string) {
  return chooseCategory({ addCustom: category, key });
}

/**
 * Start a new round as Game Master.
 * @param durationMs Round duration in milliseconds.
 * @param key Game Master access key.
 * @returns The reply.
 */
export function startRound(durationMs: number, key: string) {
  return sendJson<StartRoundRequest, OkResponse>('/api/game-master/start', { durationMs, key });
}

/**
 * Submit a word during the round.
 * @param playerId Player identifier.
 * @param word Submitted word.
 * @param key Access key (player or Game Master).
 * @param category Optional category selection.
 * @returns The reply.
 */
export function submitWord(playerId: string, word: string, key: string, category?: string) {
  return sendJson<SubmitWordRequest, SubmitWordResponse, WordRefusal | ErrorResponse>(
    '/api/round/submit',
    { playerId, word, category, key },
  );
}

/**
 * Mark a player finished with the round.
 * @param playerId Player identifier.
 * @param roundId Round identifier.
 * @param key Access key (player or Game Master).
 * @returns The reply.
 */
export function finishRound(playerId: string, roundId: number, key: string) {
  return sendJson<FinishRoundRequest, OkResponse, GameFailure>('/api/round/finish', { playerId, roundId, key });
}

/** A request without its player and key, taken from each member of a union in turn. */
type WithoutPlayer<Request> = Request extends unknown ? Omit<Request, keyof PlayerRequest> : never;

/** A ballot, as `POST /api/round/votes` takes it: the word IDs voted out, a decision on one word, or who the agent is. */
export type Ballot = WithoutPlayer<SubmitVotesRequest>;

/**
 * Submit votes for the current voting phase.
 * @param playerId Player identifier.
 * @param ballot The ballot.
 * @param key Access key (player or Game Master).
 * @returns The reply.
 */
export function submitVotes(playerId: string, ballot: Ballot, key: string) {
  return sendJson<SubmitVotesRequest, OkResponse, GameFailure>('/api/round/votes', { playerId, key, ...ballot });
}

/**
 * Eject a player as Game Master.
 * @param playerId Player identifier.
 * @param key Game Master access key.
 * @returns The reply.
 */
export function ejectPlayer(playerId: string, key: string) {
  return sendJson<EjectPlayerRequest, OkResponse>('/api/game-master/eject', { playerId, key });
}

/**
 * End the current game early as Game Master.
 * @param key Game Master access key.
 * @returns The reply.
 */
export function endGame(key: string) {
  return sendJson<KeyedRequest, OkResponse, GameFailure>('/api/game-master/end', { key });
}

/**
 * Send a game-specific action from a player.
 * @param playerId Player identifier.
 * @param action Game-specific action payload.
 * @param key Access key (player or Game Master).
 * @returns The reply.
 */
export function gameAction(playerId: string, action: GameActionRequest['action'], key: string) {
  return sendJson<GameActionRequest, OkResponse, GameFailure>('/api/round/action', { playerId, action, key });
}

/**
 * Read whether words from previous games may be reused.
 * @param accessKey Game Master access key.
 * @returns The reply.
 */
export async function getWordReuse(accessKey: string) {
  const response = await fetch(`/api/game-master/word-reuse?key=${encodeURIComponent(accessKey)}`);
  return readReply<WordReuseResponse, ErrorResponse>(response);
}

/**
 * Set whether words from previous games may be reused.
 * @param enabled True to allow reuse.
 * @param accessKey Game Master access key.
 * @returns The reply.
 */
export function setWordReuse(enabled: boolean, accessKey: string) {
  return sendJson<WordReuseRequest, WordReuseSetResponse>(
    '/api/game-master/word-reuse',
    { enabled, key: accessKey },
    'PUT',
  );
}

/**
 * Update game-specific Game Master settings.
 * @param settings Key-value settings to update.
 * @param key Game Master access key.
 * @returns The reply.
 */
export function updateGameSettings(settings: Record<string, number>, key: string) {
  return sendJson<GameSettingsRequest, OkResponse, GameFailure>('/api/game-master/settings', { settings, key });
}

/**
 * Tell the host this device is still there. Failures are ignored: a missed
 * heartbeat is exactly what the host is watching for.
 * @param key Access key (player or Game Master).
 * @param playerId The id this device holds, or empty before it joins.
 */
export function sendHeartbeat(key: string, playerId: string): void {
  const query = `key=${encodeURIComponent(key)}&page=${PAGE_ID}${playerId ? `&playerId=${encodeURIComponent(playerId)}` : ''}`;
  fetch(`/api/heartbeat?${query}`, { method: 'POST', keepalive: true }).catch(() => {});
}

/**
 * Ask to take over as Game Master.
 * @param playerId The current player asking.
 * @param key Player access key.
 * @returns The reply (`{ token }` when accepted).
 */
export function requestTakeover(playerId: string, key: string) {
  return sendJson<TakeoverAskRequest, TakeoverAskResponse>('/api/takeover/request', { playerId, key });
}

/**
 * Answer a request to take over as Game Master.
 * @param accept Whether to hand over.
 * @param key Game Master access key.
 * @returns The reply.
 */
export function answerTakeover(accept: boolean, key: string) {
  return sendJson<TakeoverAnswerRequest, OkResponse>('/api/takeover/answer', { accept, key });
}

/**
 * Swap a granted request's token for the new Game Master key.
 * @param token The token the request returned.
 * @param key Player access key.
 * @returns The reply (`{ key }` once granted).
 */
export function claimTakeover(token: string, key: string) {
  return sendJson<TakeoverClaimRequest, TakeoverClaimResponse>('/api/takeover/claim', { token, key });
}

/**
 * Whether a Game Master key this device held is still the Game Master key.
 * @param key The remembered Game Master key.
 * @returns 'current' if it is, 'stale' once the server refuses it, or
 *   'unknown' if the server couldn't be asked.
 */
export async function checkGameMasterKey(key: string): Promise<'current' | 'stale' | 'unknown'> {
  try {
    const response = await fetch(`/api/takeover/check?key=${encodeURIComponent(key)}`);
    if (response.ok) return 'current';
    return response.status === 401 || response.status === 410 ? 'stale' : 'unknown';
  } catch {
    return 'unknown';
  }
}

/**
 * Read what every enabled game says about itself: names, taglines, how to play, icons.
 * @param key Player or Game Master access key.
 * @returns The reply.
 */
export async function getCatalogue(key: string) {
  const response = await fetch(`/api/catalogue?key=${encodeURIComponent(key)}`);
  return readReply<CatalogueResponse, ErrorResponse>(response);
}

/**
 * The game's reason for refusing a request, or undefined when something else refused it.
 * @param data The body of a refused request.
 * @returns The game's reason.
 */
export function refusalReason(data: Refusal | ErrorResponse): string | undefined {
  return 'reason' in data ? data.reason : undefined;
}
