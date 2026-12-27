# Contributing to LANcade

Use `npm` (not yarn) and the README's Quick Start tools. `npm run dev` hot-reloads the backend (C++: `dev:cpp`) and frontend; `npm test` runs the tests, including the API suite (`api-tests/`); `npm run test:coverage` adds coverage. `npm run load -w api-tests` runs the 10-phone test's scripted players against a server (`api-tests/load/README.md`).

## Architecture

Games are plugins. Each game has a backend folder (`backend/src/<game>/`, engine plus `plugin.ts`) and a frontend folder (`frontend/src/<game>/`, components plus `plugin.tsx`), each with its own `tests/`. Families of games share code in folders such as `categoryclashshared/` and `undercovershared/`; everything else shared lives in `backend/src/shared/`, `frontend/src/shared/` or the `shared/` workspace (only what both sides use). The categories and word lists are in `data/`.

- The server (`create-server.ts` and `backend/src/server/`) and `App.tsx` never reference a specific game; games are found through the plugin registries in `backend/src/plugins/` and `frontend/src/plugins/`.
- Games never depend on each other. Code two games need goes in a shared folder, not copied.

## Adding a game

### 1. Backend engine

In `backend/src/yourgame/yourgame.ts`, return an object implementing `BaseGame` (see `backend/src/plugins/types.ts`): `getState`, `getLifecycleStage`, `joinPlayer`, `getWaitingOn`, `removePlayer`, `submitWord`, `submitVotes` and `startRound`, plus whichever optional methods it needs: `endGame` (End Game, and running out of players), `updateSettings`, the category methods (`selectCategory`, `addCategory`, `selectRandomCategory`), `getOlympicsResult` and `dispose` (for timers). The `/api/game-master/category` route calls the category methods (see an existing category game's factory). Add your state type to `shared/src/types.ts` and its `GameState` union; `getState()` returns it without `game` and `games`, which the server adds. The other methods' results are sent as they are, so they return the payload types in `shared/src/api.ts` (`GameReply`, `WordReply`, `CategoryChosen`…), refusing with `{ ok: false, reason }`.

**Time.** Read the time and set timers only through `clockOf(options)` from `backend/src/shared/utils/clock.ts`: the factory's `clock` option, or the real clock: `now()`, and `setTimeout`/`setInterval`, which return a timer to `cancel()`. Never call `Date.now` or the global timers: the test server (`test-server.ts`) moves its clock only on `POST /__test/clock`.

**Lifecycle stage.** `getLifecycleStage()` reports one of four stages every game shares (see `GLOSSARY.md`): `lobby`, `playing` (a round, including its voting), `between-rounds` and `complete`. The server and `App.tsx` decide what to show from the stage alone (players see the shared lobby instead of your screen in `lobby`), never from your own phase names. Map phases with a `Record` so an unmapped phase is a type error, and test the stage at each step of a real game:

```typescript
const STAGE_BY_PHASE: Record<YourGameState['phase'], LifecycleStage> = {
  idle: 'lobby', active: 'playing', voting: 'playing', finished: 'complete',
};
```

**Joining.** Someone joining while the game is `playing` waits; the server calls `joinPlayer` once the stage leaves `playing`, so your player list is fixed for a round. The `playerId` passed in is either a current player renaming or a new ID from the server; pass it to the player store unchanged.

**Waiting on players.** `getWaitingOn()` returns who the game can't move on without right now (whose turn it is, who hasn't voted), leaving out anyone a timer will move past or whose waiting is part of play. Return `[]` outside `playing`. After 15 s the server marks them **inactive** and the Game Master may eject them; a game that waits on nobody can't have players ejected mid-round.

**Ejecting.** The server removes the player from the player store, then calls `removePlayer(playerId)`; drop every trace of them (scores, turns) so nothing shows as "Unknown". The store still knows their name for results, and the server broadcasts afterwards.
- Mid-round, carry on without them and re-check what was waiting on them. If the game can't carry on, end the round with no points, go `between-rounds`, return `true`, and set `ejectingEndsRound: true` in the frontend config so the Game Master is warned. Otherwise return `false`.
- If an ejection leaves fewer than `minPlayers` while the game is underway, the server calls `endGame()` (which must return to the lobby) and awards no medals.
- The server refuses actions from anyone who isn't a current player or the Game Master before they reach your game.

Test `getWaitingOn()` in each phase, and ejecting someone you wait on.

### 2. Backend plugin

```typescript
// backend/src/yourgame/plugin.ts
export const plugin: GamePlugin = {
  definition: {
    id: 'yourgame',
    name: 'Your Game Name',
    about: {
      shortName: 'Your Game Name',
      tagline: 'One line saying what the game is',
      howToPlay: ['First short line', 'Second short line', 'Third short line'],
      icon: lineIcon('<circle cx="12" cy="12" r="8"/>'),
      medals: true,
    },
    factory: (options) => createGame(options),
  },
};
```

`about` appears on the lobby's game cards, the How to play sheet and the mobile app's home screen. The build writes it to `frontend/dist/catalogue.json`, and `GET /api/catalogue` serves the enabled games' entries.
- `shortName`: the name alone. A game in a family also sets `family`, with `name` reading `Family: Short name`.
- `tagline` at most 45 characters; `howToPlay` exactly three lines of at most 55.
- `icon`: shapes for a 24×24 line drawing, wrapped by `lineIcon`.
- `videoUrl` (optional): `demoVideo(name)`, for a short portrait video at `docs/videos/<name>.mp4` with a still at `<name>.jpg` to show until it's tapped, both shrunk with `scripts/shrink-media.js` (see Full guide), published to `https://ltmdum.github.io` (the only host the Content-Security-Policy allows). Without one, the icon shows instead.

Optional `definition` fields: `minPlayers` (default 1; Start needs this many), `maxPlayers` (counting waiting players; extra joins get `game_full`), `startCountdownMs` (3-2-1-GO before the round clock).

Register it in `backend/src/plugins/games.ts`; add the ID to `KNOWN_GAMES` in `scripts/validate-games-config.js` and `EVERY_GAME` in `api-tests/plugins/games-config.ts`, with a `HOLD_UPS` entry beside it in `waiting-players-helpers.ts` (else no case ejects mid-game) and a round in `api-tests/load/rounds.ts` for the scripted players; enable it in `games.config.json` (`{ "id": "yourgame", "displayName": "Your Game Name" }`; the build fails on unknown IDs or an empty list).

### 3. C++ server

Port the game to C++ in the same change: `server/src/yourgame/` mirrors `backend/src/yourgame/` (a `.cpp`/`.hpp` per `.ts`), registered in `server/src/plugins/games.cpp`. Its API-suite file (`api-tests/games/yourgame/`) runs against both servers, so CI fails until the port passes it. CI's inventory check is strict: each case in `backend/inventory/` must name a test that exists, so a renamed or removed test needs its entry updated.

### 4. Frontend

```tsx
// frontend/src/yourgame/plugin.tsx
export const plugin: GamePlugin = {
  config: { id: 'yourgame', name: 'Your Game Name', slogan: 'A short tagline.', defaultTimer: { minutes: '01', seconds: '00' } },
  canRender: (serverState, gameId) => gameId === 'yourgame' && /* check state shape */,
  render: (props) => <YourGame {...props} />,
};
```

Optional `config` fields:
- `timerLabel`: what the round timer is for ("Time per round"); `hideTimer` if there's none to set.
- `gameSettings`: rows in the next game's options, applied through `updateSettings()`. Types are `select` (a list), `duration` (minutes and seconds) and `switch` (1 or 0, with a `help` line). Label them plainly ("Time to finish after the first solve", not "Grace Period").
- `olympics`: takes part in the medal tally.
- `sharesWordPool`: takes part in No repeat words.
- `ejectingEndsRound`: see Ejecting.
- `countdownBetweenRounds`: play the 3-2-1 countdown when a round starts from `between-rounds` without the Game Master's Start.

Register it in `frontend/src/plugins/games.ts`. Wherever your game lists players, use `<PlayerAvatar name={name} playerId={id} />` so each shows in their party colour (grey once they've left); `usePlayerTextClass()` colours a name itself. The shared `ScoreBoard` already does this. Spread `{...NO_AUTOFILL}` into every box players type in, so Chrome's autofill strip doesn't cover it (a test checks).

### 5. Full guide

Add `docs/games/<gameid>.html` (the How to play sheet's **Full guide ›**), following an existing page: title and slogan, player count, captioned screenshots (in `docs/games/screenshots/<gameid>/`) and a rules list. Before committing screenshots or a demo video, run `node scripts/shrink-media.js` (needs ffmpeg): it shrinks new ones to the sizes CI enforces (WebP screenshots 270 px wide, videos and stills 360 px) and relinks the guides.

## Medals

`getOlympicsResult()` returns `{ podium: string[][], playerCount }` (up to three groups of names, ties sharing a group) or `null` before the game ends. The host adds the medals once each time the stage becomes `complete`; later ejections or renames never change them. Build the podium with `buildPodiumFromScores(scores)` from `shared/src/olympics.ts`, which also has:

- `awardMedals(podium, playerCount)`: Olympic tie rules (two tied for gold means no silver; three means no silver or bronze; two tied for silver means no bronze). A rule change updates the cases in `shared/medal-cases.json`.
- `medalEmojiForPodium(podium, playerCount, name)`: the emoji to show before a name (`🥇 Alice`), or `''`.

The lobby shows the tally on its medals card; a complete game with `olympics: true` shows `OlympicsMedals` below it. Telepathy is the only game without medals.

## Shared word pool

Games with `sharesWordPool: true` stop words being reused across games when No repeat words is on. In the session store, `shared:reuse-enabled` (default `true`) says whether it's on and `shared:used-words` (a `Set` of lowercased words) holds the words used. Unless `shared:reuse-enabled` is `false`, reject a word already in the set with `reason: 'used_in_previous_game'`; after accepting a word, add it. See Quick Fire, Multicat, Last Word Standing or Alphabet Race.

## Standards

- Functions under 80 lines; TSX return blocks under 50. Styling in CSS files only.
- No duplicated code: extract to a shared folder.
- New functions and classes get a JSDoc comment; keep the README current.
- New features need tests, and coverage must never drop. Fix bugs and fuzz crashes test-first.
- Coverage minimums: each `vitest.config.ts` and `server/coverage-minimums.json`. `npm run test:coverage` fails below them and raises them when beaten; commit those. CI only enforces them.
- [Conventional commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`…). Changes reach `main` through pull requests, and must pass `npm test` and `npm run build`.
