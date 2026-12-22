// Which `@lancade/shared` type each JSON payload is, by payload key. A JSON reply or
// event with no entry fails the case. A value names one exported type, or several
// joined by ` | `.

/** A route's JSON bodies, by status. */
type Statuses = Record<number, string>;

/** What every route that checks the key can refuse with. */
const ACCESS: Statuses = { 401: 'ErrorResponse', 410: 'HandedOverResponse', 429: 'ErrorResponse' };

/** What the round routes refuse with besides the game's own refusal. */
const ROUND: Statuses = { ...ACCESS, 403: 'ErrorResponse', 503: 'ErrorResponse' };

/** The JSON bodies of each route, by method and route pattern. Any route also answers 500 `ErrorResponse`. */
const ROUTES: Record<string, Statuses> = {
  'GET /health': { 200: 'OkResponse' },
  // Routes match in any case, with or without one trailing slash.
  'GET /HEALTH': { 200: 'OkResponse' },
  'GET /Health/': { 200: 'OkResponse' },
  // Any other /api/* path is missing.
  'GET /api/nope': { 404: 'ErrorResponse' },
  'GET /api/state': { ...ACCESS, 200: 'ServerState', 409: 'GameMasterConflictResponse' },
  // A route matched with the wrong method is a missing one.
  'POST /api/state': { 404: 'ErrorResponse' },
  'GET /api/games': { ...ACCESS, 200: 'GamesResponse' },
  // Its 401 is text, and its 200 a stream.
  'GET /api/events': {
    409: 'GameMasterConflictResponse', 410: 'HandedOverResponse', 429: 'ErrorResponse', 503: 'ErrorResponse',
  },
  // Its 413 and 415 are bodies the JSON parser refuses.
  'POST /api/players/join': {
    ...ACCESS, 200: 'JoinPlayerResponse', 400: 'ErrorResponse', 409: 'ErrorResponse', 413: 'ErrorResponse',
    415: 'ErrorResponse', 503: 'ErrorResponse',
  },
  'GET /api/catalogue': { ...ACCESS, 200: 'CatalogueResponse' },
  'POST /api/heartbeat': ACCESS,
  'GET /api/takeover/check': ACCESS,
  'POST /api/takeover/request': { ...ACCESS, 200: 'TakeoverAskResponse', 403: 'ErrorResponse', 409: 'ErrorResponse' },
  'POST /api/takeover/answer': { ...ACCESS, 200: 'OkResponse', 409: 'ErrorResponse' },
  'POST /api/takeover/claim': { ...ACCESS, 200: 'TakeoverClaimResponse', 403: 'ErrorResponse' },
  'POST /api/round/submit': { ...ROUND, 200: 'SubmitWordResponse', 400: 'WordRefusal | ErrorResponse' },
  'POST /api/round/finish': { ...ROUND, 200: 'OkResponse', 400: 'Refusal | ErrorResponse' },
  'POST /api/round/votes': { ...ROUND, 200: 'OkResponse', 400: 'Refusal' },
  'POST /api/round/action': { ...ROUND, 200: 'OkResponse', 400: 'Refusal | ErrorResponse' },
  'POST /api/game-master/start': {
    ...ACCESS, 200: 'OkResponse', 400: 'ErrorResponse', 409: 'ErrorResponse', 503: 'ErrorResponse',
  },
  'POST /api/game-master/category': {
    ...ACCESS, 200: 'CategoryChosen | CategoriesChosen', 400: 'Refusal | ErrorResponse', 503: 'ErrorResponse',
  },
  'POST /api/game-master/game': { ...ACCESS, 200: 'SelectGameResponse', 400: 'ErrorResponse', 409: 'ErrorResponse' },
  'POST /api/game-master/eject': {
    ...ACCESS, 200: 'OkResponse', 400: 'ErrorResponse', 404: 'ErrorResponse', 409: 'ErrorResponse', 503: 'ErrorResponse',
  },
  'POST /api/game-master/end': { ...ACCESS, 200: 'OkResponse', 400: 'Refusal | ErrorResponse', 503: 'ErrorResponse' },
  'POST /api/game-master/settings': { ...ACCESS, 200: 'OkResponse', 400: 'Refusal | ErrorResponse', 503: 'ErrorResponse' },
  'GET /api/game-master/word-reuse': { ...ACCESS, 200: 'WordReuseResponse' },
  'PUT /api/game-master/word-reuse': { ...ACCESS, 200: 'WordReuseSetResponse', 400: 'ErrorResponse' },
  // Its 200 is the page's HTML.
  'GET /p/:key': {},
  // The page, and files: a range past the end of one is 416.
  'GET /': { 416: 'ErrorResponse' },
  'GET /favicon.png': { 416: 'ErrorResponse' },
  // Its files and its 404 aren't JSON.
  'GET /assets/*': { 416: 'ErrorResponse', 429: 'ErrorResponse' },
  'GET /docs/*': { 416: 'ErrorResponse' },
};

/** The events the stream sends, by name. */
const EVENTS: Record<string, string> = {
  state: 'ServerState',
  handover: 'HandoverEvent',
};

/** The type of each payload key: method, route pattern and status, or an event's name. */
export const PAYLOAD_TYPES: Record<string, string> = {
  ...Object.fromEntries(Object.entries(ROUTES).flatMap(([route, statuses]) =>
    Object.entries({ ...statuses, 500: 'ErrorResponse' }).map(([status, type]) => [`${route} ${status}`, type]))),
  ...EVENTS,
};
