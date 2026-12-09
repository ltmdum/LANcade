# Contributing to LANcade

## Getting Started

- Use `npm install` (yarn is not used in this project).
- Start the dev server with `npm run dev` — this runs both the backend (`localhost:<port>`) and frontend (`localhost:5173`) with hot reload. The backend port is randomised between 3000–3100; check the console output for the URL.
- Build all packages with `npm run build`.
- Run tests with `npm test`, or `npm run test:coverage` to also measure test coverage.

## Architecture

LANcade uses an extensible plugin system:

- **Backend plugins** (`backend/src/*/plugin.ts`) register game logic with the server. Each game is a self-contained module with no dependencies on other games.
- **Frontend plugins** (`frontend/src/*/plugin.tsx`) register game UIs with the player-facing app. Each game UI is a self-contained component.
- The server (`backend/src/server.ts`) and the frontend shell (`frontend/src/App.tsx`) must never import or reference any game-specific code. Games are discovered and loaded purely through the plugin registry.

**Key rule:** All games must be completely independent of each other. If multiple games need the same utility, extract it to a shared location (`frontend/src/shared/`, `backend/src/shared/`, or the shared workspace) rather than duplicating it across games.

## Project Structure

```
lancade/
├── games.config.json           # Enabled games with display names
├── .github/workflows/ci.yml    # Build + test on push/PR to main
├── scripts/
│   └── validate-games-config.js
├── frontend/                   # React + Vite + TailwindCSS
│   └── src/
|       ├── shared/
│       │   ├── components/         # Shared UI components (each with .tsx and .css)
│       │   ├── hooks/              # Shared React hooks (useServerState, useGameUtils)
│       │   ├── tests/              # Shared tests
│       │   │   └── utils/          # Shared utility tests
│       │   ├── types/              # Shared TypeScript types (GameProps)
│       │   └── utils/              # Shared utilities (wordSubmission, voting, roundActions)
|       ├── categoryclashshared/
│       │   ├── components/         # Components shared by Category Clash games
│       │   ├── hooks/              # Hooks shared by Category Clash games
│       │   ├── tests/              # Category Clash shared tests
│       │   │   └── utils/          # Category Clash shared utility tests
│       │   └── utils/              # Utility functions shared by Category Clash games
|       ├── quickFire/
│       │   ├── components/         # Quick Fire specific components
│       │   ├── hooks/              # Quick Fire specific hooks
│       │   ├── utils/              # Quick Fire specific utility functions
│       │   ├── QuickFireGame.tsx
│       │   └── plugin.tsx          # Quick Fire frontend plugin registration
|       ├── multicat/
│       │   ├── components/         # Multicat specific components
│       │   ├── hooks/              # Multicat specific hooks
│       │   ├── utils/              # Multicat specific utility functions
│       │   ├── MulticatGame.tsx
│       │   └── plugin.tsx          # Multicat frontend plugin registration
|       ├── lastWordStanding/
│       │   ├── components/         # Last Word Standing specific components
│       │   ├── hooks/              # Last Word Standing specific hooks
│       │   ├── utils/              # Last Word Standing specific utility functions
│       │   ├── LastWordStandingGame.tsx
│       │   └── plugin.tsx          # Last Word Standing frontend plugin registration
|       ├── fiveLetterWord/
│       │   ├── components/         # 5 Letter Word specific components
│       │   ├── tests/              # 5 Letter Word specific tests
│       │   ├── FiveLetterWordGame.tsx
│       │   └── plugin.tsx          # 5 Letter Word frontend plugin registration
|       ├── mindMatch/
│       │   ├── components/         # Mind Match specific components
│       │   ├── tests/              # Mind Match specific tests
│       │   ├── MindMatchGame.tsx
│       │   └── plugin.tsx          # Mind Match frontend plugin registration
|       ├── alphabetRace/
│       │   ├── components/         # Alphabet Race specific components
│       │   ├── tests/              # Alphabet Race specific tests
│       │   ├── AlphabetRaceGame.tsx
│       │   └── plugin.tsx          # Alphabet Race frontend plugin registration
|       ├── undercoverAgent/
│       │   ├── components/         # Undercover Agent specific components
│       │   ├── tests/              # Undercover Agent specific tests
│       │   ├── UndercoverAgentGame.tsx
│       │   └── plugin.tsx          # Undercover Agent frontend plugin registration
|       ├── tradingExchange/
│       │   ├── components/         # Trading Exchange specific components
│       │   ├── tests/              # Trading Exchange specific tests
│       │   ├── utils/              # Trading Exchange specific utility functions
│       │   ├── TradingExchangeGame.tsx
│       │   └── plugin.tsx          # Trading Exchange frontend plugin registration
|       ├── ninedash/
│       │   ├── components/         # Nine Dash specific components (LetterGrid, active panel)
│       │   ├── tests/              # Nine Dash specific tests
│       │   ├── NineDashGame.tsx
│       │   └── plugin.tsx          # Nine Dash frontend plugin registration
│       └── plugins/            # Frontend plugin system
├── backend/            # Express + TypeScript
│   └── src/
|       ├── shared/
│       │   ├── stores/         # Shared state management
│       │   ├── utils/          # Shared utility functions
│       │   ├── data/           # Word list JSON files
│       │   └── tests/          # Shared Vitest tests
|       ├── categoryclashshared/
│       │   ├── stores/         # CategoryClash-specific stores
│       │   ├── utils/          # CategoryClash-specific utility functions
│       │   ├── tests/          # CategoryClash-specific Vitest tests
│       │   └── categoryclash-engine.ts
|       ├── quickFire/
│       │   ├── stores/         # Quick Fire specific stores
│       │   ├── utils/          # Quick Fire specific utility functions
│       │   ├── tests/          # Quick Fire specific Vitest tests
│       │   ├── quickfire.ts
│       │   └── plugin.ts       # Backend plugin registration
|       ├── multicat/
│       │   ├── stores/         # Multicat specific stores
│       │   ├── utils/          # Multicat specific utility functions
│       │   ├── tests/          # Multicat specific Vitest tests
│       │   ├── multicat.ts
│       │   └── plugin.ts
|       ├── lastWordStanding/
│       │   ├── stores/         # Last Word Standing specific stores
│       │   ├── utils/          # Last Word Standing specific utility functions
│       │   ├── tests/          # Last Word Standing specific Vitest tests
│       │   ├── lastwordstanding.ts
│       │   └── plugin.ts
|       ├── fiveLetterWord/
│       │   ├── tests/          # 5 Letter Word specific Vitest tests
│       │   ├── fiveletterword.ts
│       │   ├── scoring.ts      # Guess-style letter evaluation
│       │   ├── word-list.ts    # Word list loading utilities (full dict for guesses, curated for answers)
│       │   └── plugin.ts
|       ├── mindMatch/
│       │   ├── tests/          # Mind Match specific Vitest tests
│       │   ├── mindmatch.ts
│       │   ├── prompts.json    # Fill-in-the-blank prompts
│       │   └── plugin.ts
|       ├── alphabetRace/
│       │   ├── tests/          # Alphabet Race specific Vitest tests
│       │   ├── alphabetrace.ts
│       │   └── plugin.ts
|       ├── undercoverAgent/
│       │   ├── tests/          # Undercover Agent specific Vitest tests
│       │   ├── undercoveragent.ts
│       │   └── plugin.ts
|       ├── tradingExchange/
│       │   ├── tests/          # Trading Exchange specific Vitest tests
│       │   ├── tradingexchange.ts
│       │   ├── matching.ts     # Order matching algorithms
│       │   └── plugin.ts
|       ├── ninedash/
│       │   ├── tests/          # Nine Dash specific Vitest tests
│       │   ├── grid.ts         # Grid generation and letter jumbling
│       │   ├── word-source.ts  # Loads curated nine-letter seed words
│       │   ├── ninedash.ts
│       │   └── plugin.ts
│       └── plugins/        # Backend plugin system
│           └── tests/          # Vitest tests (mirrors src structure)
├── shared/         # Shared types between frontend and backend
└── package.json    # Root workspace configuration
```

## Game Configuration

Games are enabled via `games.config.json` in the project root:

```json
{
  "games": [
    { "id": "telepathy", "displayName": "Telepathy" },
    { "id": "lastwordstanding", "displayName": "Last Word Standing" }
  ]
}
```

Each entry has an `id` (matching the game plugin ID) and a `displayName` (shown in app UI). The config is validated at build time — invalid IDs or an empty list will fail the build.

## Adding a New Game

### 1. Create the Backend Game Engine

Create your game in `backend/src/yourgame/`:

```typescript
// backend/src/yourgame/yourgame.ts
import { PlayerStore } from '../shared/stores/player-store.js';
import { SessionStore } from '../shared/stores/session-store.js';

export interface YourGameOptions {
  onStateChange?: () => void;
  playerStore?: PlayerStore;
  sessionStore?: SessionStore;
}

export function createGame(options: YourGameOptions) {
  return {
    getState: () => ({ /* game state */ }),
    getLifecycleStage: () => 'lobby',
    joinPlayer: (payload) => ({ ok: true, playerId: '...', name: '...' }),
    removePlayer: (playerId) => false,
    getWaitingOn: () => [],
    submitWord: (playerId, word) => ({ ok: true }),
    submitVotes: (playerId, votes) => ({ ok: true }),
    startRound: (durationMs) => ({ ok: true }),
    updateSettings: (settings) => ({ ok: true }),
    getOlympicsResult: () => null,
  };
}
```

The game engine must implement `BaseGame` methods. Optional interfaces include:
- `selectCategory(category)`, `addCategory(category)`, `selectRandomCategory()` — for category-based games
- `updateSettings(settings)` — for games with options the Game Master can change
- `getOlympicsResult()` — for session olympics support
- `dispose()` — for games with timers that need cleanup

#### Lifecycle stage

Every game must implement `getLifecycleStage()`. It reports where the game is in its run, in four stages every game shares (see `GLOSSARY.md`):

| Stage | Meaning |
|---|---|
| `lobby` | Before the game starts, while players gather and the Game Master picks settings |
| `playing` | A round is being played, including any voting within it |
| `between-rounds` | A round has ended and the next one hasn't started (games with several rounds) |
| `complete` | The game has finished and its results are showing |

The server sends the stage to every client, and the server and `App.tsx` decide what to show (the players' lobby, which replaces the game's own screen in the `lobby` stage, End Game, the compact header, the medal tally) and whether the Game Master can switch games from the stage alone. They never read a game's own phase names. Map each of your game's phases onto a stage with a `Record`, so adding a phase without mapping it is a type error:

```typescript
const STAGE_BY_PHASE: Record<YourGameState['phase'], LifecycleStage> = {
  idle: 'lobby',
  active: 'playing',
  voting: 'playing',
  finished: 'complete',
};
```

Add a test that drives a real game through its phases and checks the stage at each step.

#### Joining

Your game never has to handle a player arriving mid-round. Someone who joins while the game is `playing` becomes a waiting player: the server holds them back and calls your `joinPlayer` once the stage leaves `playing` (between rounds, once complete, or after End Game). The `playerId` passed to `joinPlayer` is either a current player's ID (they're changing their name) or the ID the server has assigned a new player; pass it on to the player store unchanged. Anything your game sets up per round (hands, turn order, roles) can treat the player list as fixed until the stage leaves `playing`.

#### Waiting on players

Every game must implement `getWaitingOn()`. It returns the players your game can't move on without right now: those who still have to act before the current step can end, such as the player whose turn it is, or those who haven't voted. Leave out anyone a timer will move past, and anyone whose waiting is part of play (Telepathy's card holders). Return an empty list in the lobby, between rounds and once complete.

The server marks a player **inactive** once your game has waited on them for 15 seconds (see `GLOSSARY.md`), and shows them to the Game Master under "Holding up the game". Only then can the Game Master eject them during a round, so a game that waits on nobody never has a player ejected mid-round.

#### Ejecting

Every game must implement `removePlayer(playerId)`. When the Game Master ejects a player, the server removes them from the player store first and then calls `removePlayer`, so your game already sees only the players who remain. The player store still knows their name, so results can name them. Drop every trace of them that would otherwise show as "Unknown", such as their score. The server broadcasts the new state afterwards, so `removePlayer` doesn't need to.

The Game Master can eject anyone in the lobby or once the game is complete. During a round they can only eject an inactive player, and between rounds only an offline one. When `removePlayer` is called during a round, carry on without the player and re-check whatever was waiting on them (Mind Match counts a word they already submitted for the others, but gives them no points). If your game can't carry on, end the round with no points and go between rounds, as the two Undercover Agent games do, and set `ejectingEndsRound: true` in the frontend config so the Game Master is warned first. `removePlayer` returns `true` only when it ended the round early like this, so everyone is told "Dave was ejected, so the round ended."; return `false` otherwise, even if the round then finishes because nobody else is left to wait on.

Your game doesn't need to handle running out of players. If an ejection leaves fewer than `minPlayers` while the game is underway, the server ends it with `endGame()`, which must take it back to the lobby, and no medals are awarded. If waiting players couldn't make up the numbers, `removePlayer` isn't called first. Waiting players count when the ejection ends the round, since they join before the next one.

Only current players and the Game Master can act in a game: the server refuses submissions, votes and actions from anyone else, including waiting players and ejected players, before they reach your game.

A test in `backend/src/plugins/tests/waiting-players.test.ts` ejects a player from every registered game in the lobby and checks that no trace of them is left, and that the next round starts without them. Add tests of your own for `getWaitingOn()` in each phase and for ejecting a player your game is waiting on.

### 2. Create the Backend Plugin

```typescript
// backend/src/yourgame/plugin.ts
import type { GamePlugin, GameFactoryOptions, BaseGame } from '../../plugins/types.js';
import { lineIcon } from '../plugins/line-icon.js';
import { createGame } from './yourgame.js';

function factory(options: GameFactoryOptions): BaseGame {
  return createGame({
    onStateChange: options.onStateChange,
    playerStore: options.playerStore,
    sessionStore: options.sessionStore,
  });
}

export const plugin: GamePlugin = {
  definition: {
    id: 'yourgame',
    name: 'Your Game Name',
    about: {
      shortName: 'Your Game Name',
      tagline: 'One line saying what the game is',
      howToPlay: [
        'First short line on how to play',
        'Second short line',
        'Third short line',
      ],
      icon: lineIcon('<circle cx="12" cy="12" r="8"/>'),
      medals: true,
    },
    factory,
  },
};
```

`about` is what hosts and players see before they play: in the game picker, the How to play sheet and the mobile app's home screen. The build writes it for every game to `frontend/dist/catalogue.json`, and the server serves the enabled games' entries from `GET /api/catalogue`.
- `shortName` — the name on its own. If the game belongs to a family, set `family` too and make `name` read `Family: Short name` (e.g. `Category Clash: Multicat`)
- `tagline` — one line, at most 45 characters
- `howToPlay` — exactly three lines, at most 55 characters each
- `icon` — shapes for a 24×24 line drawing, wrapped by `lineIcon` so screens can colour it
- `videoUrl` — optional link to a short portrait video of the game being played, hosted on the LANcade website (`https://ltmdum.github.io/...`); the server's Content-Security-Policy blocks videos from anywhere else. The How to play sheet shows it as a thumbnail that plays almost full screen; without one, or without internet, the sheet shows the icon instead
- `medals` — whether the game awards medals

Optional definition fields:
- `startCountdownMs` — milliseconds of 3-2-1-GO countdown before the round clock starts when the Game Master starts a round; only players in the round see it
- `minPlayers` — the fewest players the game can be played with (defaults to 1). The host won't start a round with fewer, and ends the game if an ejection leaves fewer
- `maxPlayers` — the most players the game takes, counting waiting players; further joins are refused with `game_full`

If your game supports categories (selecting / adding categories) you must also forward those methods from the game instance to the server route handler. See existing category-based plugins for the pattern used in the factory function. Categories are managed via the `/api/game-master/category` route in `server.ts` which calls `selectCategory`, `selectRandomCategory`, and `addCategory` on the active game.

### 3. Register the Backend Plugin

Add to `backend/src/plugins/games.ts`:

```typescript
import { plugin as yourgamePlugin } from '../yourgame/plugin.js';

// In the registration section:
gameRegistry.register(yourgamePlugin);
```

### 4. Create the Frontend Game Component

Create your game UI in `frontend/src/yourgame/`:

```tsx
// frontend/src/yourgame/YourGame.tsx
export function YourGame({ serverState, playerId, ... }) {
  return <div>...</div>;
}
```

Wherever your game lists players (scores, results, votes), show each one with `<PlayerAvatar name={name} playerId={id} />` from `shared/components/PlayerAvatar`. It picks up the player's party colour, so they look the same as in the lobby, and shows someone who has left in grey. The shared `ScoreBoard` already does this. To write a name itself in the player's colour, use `usePlayerTextClass()` from `shared/hooks/usePlayerColours` and add the class it gives for their ID.

### 5. Create the Frontend Plugin

```tsx
// frontend/src/yourgame/plugin.tsx
import type { GamePlugin, GameComponentProps } from '../../plugins/types';
import { YourGame } from './YourGame';

export const plugin: GamePlugin = {
  config: {
    id: 'yourgame',
    name: 'Your Game Name',
    slogan: 'A short tagline for your game.',
    defaultTimer: { minutes: '01', seconds: '00' },
    timerLabel: 'Time per round',
    olympics: true,
    sharesWordPool: false,
    gameSettings: [
      { key: 'rounds', label: 'Rounds', type: 'select', options: [...], defaultValue: 3 },
    ],
  },
  canRender: (serverState, gameId) => {
    return gameId === 'yourgame' && /* check state shape */;
  },
  render: (props) => <YourGame {...props} />,
};
```

The `config` object supports these optional fields:
- `olympics` (`boolean`) — set `true` for games that participate in the session-wide medal tally
- `ejectingEndsRound` (`boolean`) — set `true` if ejecting a player mid-round ends the round, so the Game Master's confirmation warns "Ejecting Dave will end the round."
- `sharesWordPool` (`boolean`) — set `true` if the game contributes to / reads from the shared word pool
- `timerLabel` — what the round timer is for, in plain English ("Time per round", "Time to vote"); the timer's row in the next game's options
- `gameSettings` — declarative Game Master settings, each a row in the next game's options; handled on the backend via `updateSettings()`. Label them in plain English (say "Time to finish after the first solve", not "Grace Period"):
  - `select` — a choice from a list, on a wheel under its row
  - `duration` — a time, on a minutes and seconds wheel (seconds in steps of 5)
  - `switch` — on (1) or off (0), with a `help` line saying what turning it on does
- `hideTimer` — the game has no round timer to set
- `countdownBetweenRounds` (`boolean`) — play the 3-2-1 countdown when a new round starts from the `between-rounds` stage, for games whose later rounds start without the Game Master Start button (and so without the server's countdown)

### 6. Register the Frontend Plugin

Add to `frontend/src/plugins/games.ts`:

```typescript
import { plugin as yourgamePlugin } from '../yourgame/plugin';

// In the registration section:
gamePluginRegistry.register(yourgamePlugin);
```

### 7. Update the Validation Script

Add your game ID to `scripts/validate-games-config.js`:

```javascript
const KNOWN_GAMES = new Set([
  'quickfire',
  'multicat',
  'lastwordstanding',
  'yourgame',  // Add your game here
]);
```

### 8. Enable Your Game

Add to `games.config.json`:

```json
{
  "games": [
    { "id": "telepathy", "displayName": "Telepathy" },
    { "id": "quickfire", "displayName": "Category Clash: Quick Fire" },
    { "id": "multicat", "displayName": "Category Clash: Multicat" },
    { "id": "lastwordstanding", "displayName": "Last Word Standing" },
    { "id": "yourgame", "displayName": "Your Game Name" }
  ]
}
```

### 9. Add Tests

Create tests for your game logic in `backend/src/tests/yourgame/`. If your game has a frontend component, add frontend tests too.

### 10. Create a Tutorial Page

Every game must ship with an HTML tutorial page at `docs/games/<gameid>.html`. This page is the **Full guide ›** link in the game's How to play sheet and serves as the primary reference for players.

The page should follow the same structure as existing game pages:

- **Title and slogan** at the top
- **Player count** recommendation
- **Tutorial section** with gameplay screenshots in horizontally scrollable rows, each with a caption explaining what the player sees
- **Rules section** summarising the game rules in a bulleted list

Use the existing pages (e.g. `docs/games/quickfire.html`) as a template. Screenshots go in `docs/games/screenshots/<gameid>/`.

## Olympics Medal System

Games can participate in a session-wide medal tally by implementing the olympics contract.

### Backend Contract

Implement `getOlympicsResult()` on the game engine. It must return `{ podium: string[][], playerCount: number } | null`:

- `podium` — array of up to 3 groups: `[[1st place names], [2nd place names], [3rd place names]]`. Tied players share a group.
- `playerCount` — total number of players who participated (including those with 0 score).
- Return `null` if the game has not finished or does not support olympics.

The host adds the podium's medals to the tally once each time the game's lifecycle stage becomes `complete`. Ejecting or renaming a player on the results screen can change the podium, but never awards medals again or takes them back.

Use `buildPodiumFromScores(scores)` from `shared/src/olympics.ts` to build a podium from a `Record<string, number>` of player scores. This function includes all players regardless of score (no score filtering).

### Tie Rules

Medals follow standard Olympic tie rules:
- 2+ tied for 1st → skip silver, bronze goes to the 3rd-place group (if any)
- 3+ tied for 1st → skip silver and bronze
- 2+ tied for 2nd → skip bronze
- Single group → only gold

Use `awardMedals(podium, playerCount)` from `shared/src/olympics.ts` to apply these rules and get the medal groups.

### Medal Emoji Placement

Display the medal emoji **before** the player name: `🥇 Alice`. Use `medalEmojiForPodium(podium, playerCount, playerName)` — a 3-argument function that internally calls `awardMedals` and returns the emoji for the given player name, or an empty string if the player did not medal.

### Medal Tally

In the lobby, the Game Master and players see the medals on the lobby's medals card (`frontend/src/shared/components/lobby/LobbyMedals.tsx`), most golds first.

Once a game with `olympics: true` is `complete`, `App.tsx` renders the `OlympicsMedals` component (`frontend/src/shared/components/OlympicsMedals.tsx`) below the game view. It is wrapped in a `<Panel title="Medal Tally">` and shows all session players.

### Frontend Config

Set `olympics: true` on the frontend game plugin config to signal that the game participates in the medal system. Telepathy is the only game currently opted out.

### Utilities

All olympics utilities live in `shared/src/olympics.ts` and are re-exported from `shared/src/index.ts`:

| Function | Description |
|---|---|
| `buildPodiumFromScores(scores)` | Build podium from score map (no score filter) |
| `awardMedals(podium, playerCount)` | Assign medals with Olympic tie rules |
| `medalEmojiForPodium(podium, playerCount, playerName)` | Get emoji string for a player (3-arg) |
| `mergeMedalTallies(tallies)` | Merge multiple tallies into one |

## Cross-Game Shared Word Pool

Games can opt into a shared word pool that prevents the same word from being used across different game types in the same session.

### Frontend Config

Set `sharesWordPool: true` on the frontend game plugin config. This shows a "Prevent reusing words" toggle in the Game Master panel, labeled with all participating game names.

### Backend Contract

Use `sessionStore` with these reserved keys:

- **`shared:reuse-enabled`** (`boolean`, default `true`) — whether reuse prevention is active. Read before accepting a word.
- **`shared:used-words`** (`Set<string>`) — the set of lowercased words already used across all participating games. Read to check; write new words after accepting.

The typical pattern on `submitWord`:
1. Before accepting a word, check `shared:reuse-enabled`. If not `false`, check whether the word exists in `shared:used-words` and reject with `reason: 'used_in_previous_game'` if found.
2. After accepting a word, add it (lowercased) to `shared:used-words`.

See `backend/src/quickFire/quickfire.ts`, `backend/src/multicat/multicat.ts`, `backend/src/lastWordStanding/lastwordstanding.ts`, or `backend/src/alphabetRace/alphabetrace.ts` for reference implementations.

### Important Notes

- Words are stored lowercased. Normalize before checking / inserting.
- The `Set` type in sessionStore is serialized as an array. Access it with `sessionStore.get<Set<string>>(SHARED_KEY)` — the store handles deserialization.
- The toggle defaults to "prevent reuse" (checked). Respect its value even if your game doesn't have its own word-pool logic — it may be reusing a shared engine that handles it for you.

## Code Standards

### Functions and Components

- Functions should stay under 80 lines. If a function is getting too long, break it into smaller focused functions.
- TSX return expressions should stay under 50 lines. If the JSX is getting too long, extract parts into sub-components.
- All styling goes in CSS files — no inline styles.

### Code Duplication

Avoid duplicating code. If you find yourself copying code from another game or file, instead extract it to a shared location (`frontend/src/shared/`, `backend/src/shared/`, or the shared workspace) so all games can use it.

## Testing

LANcade uses **vitest** for testing.

- When adding a new feature, you must also add tests for it. Test coverage, as a percentage of the codebase, must never decrease.
- When fixing a bug, start by writing a test that reproduces the bug. Only then fix the code so the new test passes.

Run the full test suite with:
```bash
npm test
```

Run the suite with coverage with:
```bash
npm run test:coverage
```

Coverage minimums live in `coverage.thresholds` in `backend/vitest.config.ts` and `frontend/vitest.config.ts`. A run fails when coverage drops below them. When a local run beats them, vitest raises them automatically in the config file, so commit the updated config with your change. CI enforces the minimums without changing them. The HTML report is written to `backend/coverage/` and `frontend/coverage/`.

## Git Workflow

- Commit messages follow [conventional commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `refactor:`, `style:`, `chore:`, etc.
- Code that fails `npm test` or `npm run build` will fail CI checks and cannot be merged, always verify before committing.
- Changes go through pull requests to the `main` branch. Direct pushes to `main` are disabled.

## Documentation

- Keep the README up to date with the state of the repo.
- New functions and classes must have a JSDoc comment explaining what they do.
