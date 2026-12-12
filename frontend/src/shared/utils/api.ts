import { PAGE_ID } from './pageId';
/**
 * Join as a player and get an assigned id.
 * @param name Player name.
 * @param playerId Existing player id or null.
 * @param key Access key from the invite URL.
 * @returns Response and parsed payload.
 */
export async function joinPlayer(name: string, playerId: string | null, key: string) {
  const response = await fetch('/api/players/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim(), playerId, key }),
  });
  return { response, data: await response.json() };
}

/**
 * Select a game as Game Master.
 * @param gameId Game identifier.
 * @param key Game Master access key.
 * @returns Response and parsed payload.
 */
export async function selectGame(gameId: string, key: string) {
  const response = await fetch('/api/game-master/game', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gameId, key }),
  });
  return { response, data: await response.json() };
}

/**
 * Select a category as Game Master.
 * @param category Category name.
 * @param key Game Master access key.
 * @returns Response and parsed payload.
 */
export async function selectCategory(category: string, key: string) {
  const response = await fetch('/api/game-master/category', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ category, key }),
  });
  return { response, data: await response.json() };
}

/**
 * Select random categories as Game Master.
 * @param key Game Master access key.
 * @param count Optional number of categories to select.
 * @returns Response and parsed payload.
 */
export async function selectRandomCategory(key: string, count?: number) {
  const response = await fetch('/api/game-master/category', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ random: true, count, key }),
  });
  return { response, data: await response.json() };
}

/**
 * Select multiple categories as Game Master.
 * @param categories Categories to select.
 * @param key Game Master access key.
 * @returns Response and parsed payload.
 */
export async function selectCategories(categories: string[], key: string) {
  const response = await fetch('/api/game-master/category', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ categories, key }),
  });
  return { response, data: await response.json() };
}

/**
 * Add a custom category as Game Master.
 * @param category Category name to add.
 * @param key Game Master access key.
 * @returns Response and parsed payload.
 */
export async function addCustomCategory(category: string, key: string) {
  const response = await fetch('/api/game-master/category', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ addCustom: category, key }),
  });
  return { response, data: await response.json() };
}

/**
 * Start a new round as Game Master.
 * @param durationMs Round duration in milliseconds.
 * @param key Game Master access key.
 * @returns Response and parsed payload.
 */
export async function startRound(durationMs: number, key: string) {
  const response = await fetch('/api/game-master/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ durationMs, key }),
  });
  return { response, data: await response.json() };
}

/**
 * Submit a word during the round.
 * @param playerId Player identifier.
 * @param word Submitted word.
 * @param key Access key (player or Game Master).
 * @param category Optional category selection.
 * @returns Response and parsed payload.
 */
export async function submitWord(playerId: string, word: string, key: string, category?: string) {
  const response = await fetch('/api/round/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerId, word, category, key }),
  });
  return { response, data: await response.json() };
}

/**
 * Mark a player finished with the round.
 * @param playerId Player identifier.
 * @param roundId Round identifier.
 * @param key Access key (player or Game Master).
 * @returns Response and parsed payload.
 */
export async function finishRound(playerId: string, roundId: number, key: string) {
  const response = await fetch('/api/round/finish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerId, roundId, key }),
  });
  return { response, data: await response.json() };
}

/**
 * Submit votes for the current voting phase.
 * @param playerId Player identifier.
 * @param votes Vote payload or decision.
 * @param key Access key (player or Game Master).
 * @returns Response and parsed payload.
 */
export async function submitVotes(playerId: string, votes: string[] | { decision: string }, key: string) {
  const body = { playerId, key, ...(Array.isArray(votes) ? { downvotedWordIds: votes } : { decision: votes.decision }) };
  const response = await fetch('/api/round/votes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { response, data: await response.json() };
}

/**
 * Eject a player as Game Master.
 * @param playerId Player identifier.
 * @param key Game Master access key.
 * @returns Response and parsed payload.
 */
export async function ejectPlayer(playerId: string, key: string) {
  const response = await fetch('/api/game-master/eject', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerId, key }),
  });
  return { response, data: await response.json() };
}

/**
 * End the current game early as Game Master.
 * @param key Game Master access key.
 * @returns Response and parsed payload.
 */
export async function endGame(key: string) {
  const response = await fetch('/api/game-master/end', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key }),
  });
  return { response, data: await response.json() };
}

/**
 * Send a game-specific action from a player.
 * @param playerId Player identifier.
 * @param action Game-specific action payload.
 * @param key Access key (player or Game Master).
 * @returns Response and parsed payload.
 */
export async function gameAction(playerId: string, action: unknown, key: string) {
  const response = await fetch('/api/round/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerId, action, key }),
  });
  return { response, data: await response.json() };
}

/**
 * Read whether words from previous games may be reused.
 * @param accessKey Game Master access key.
 * @returns Response and parsed payload (`{ enabled: boolean }`).
 */
export async function getWordReuse(accessKey: string) {
  const response = await fetch(`/api/game-master/word-reuse?key=${encodeURIComponent(accessKey)}`);
  return { response, data: await response.json() };
}

/**
 * Set whether words from previous games may be reused.
 * @param enabled True to allow reuse.
 * @param accessKey Game Master access key.
 * @returns Response and parsed payload.
 */
export async function setWordReuse(enabled: boolean, accessKey: string) {
  const response = await fetch('/api/game-master/word-reuse', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled, key: accessKey }),
  });
  return { response, data: await response.json() };
}

/**
 * Update game-specific Game Master settings.
 * @param settings Key-value settings to update.
 * @param key Game Master access key.
 * @returns Response and parsed payload.
 */
export async function updateGameSettings(settings: Record<string, number>, key: string) {
  const response = await fetch('/api/game-master/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ settings, key }),
  });
  return { response, data: await response.json() };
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
 * Post JSON to an endpoint.
 * @param url Endpoint path.
 * @param body JSON body.
 * @returns Response and parsed payload.
 */
async function postJson(url: string, body: unknown) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { response, data: await response.json() };
}

/**
 * Ask to take over as Game Master.
 * @param playerId The current player asking.
 * @param key Player access key.
 * @returns Response and parsed payload (`{ token }` when accepted).
 */
export function requestTakeover(playerId: string, key: string) {
  return postJson('/api/takeover/request', { playerId, key });
}

/**
 * Answer a request to take over as Game Master.
 * @param accept Whether to hand over.
 * @param key Game Master access key.
 * @returns Response and parsed payload.
 */
export function answerTakeover(accept: boolean, key: string) {
  return postJson('/api/takeover/answer', { accept, key });
}

/**
 * Swap a granted request's token for the new Game Master key.
 * @param token The token the request returned.
 * @param key Player access key.
 * @returns Response and parsed payload (`{ key }` once granted).
 */
export function claimTakeover(token: string, key: string) {
  return postJson('/api/takeover/claim', { token, key });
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
 * @returns Response and parsed payload (`{ games: GameCatalogueEntry[] }`).
 */
export async function getCatalogue(key: string) {
  const response = await fetch(`/api/catalogue?key=${encodeURIComponent(key)}`);
  return { response, data: await response.json() };
}
