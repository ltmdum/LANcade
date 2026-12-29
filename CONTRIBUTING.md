# Contributing to LANcade

Use `npm` (not yarn) and the README's Quick Start tools. `npm run dev` rebuilds and restarts the C++ server on each save and hot-reloads the frontend; `npm test` runs the tests, including the API suite (`api-tests/`) against the C++ test host; `npm run test:coverage` adds coverage and the API suite against Node (`npm run test:node -w api-tests`, which alone writes its shape snapshots). `npm run load -w api-tests` runs the 10-phone test's scripted players against a server (`api-tests/load/README.md`).

## Architecture

Games are plugins. Each game has a server folder (`server/src/<game>/`, engine plus `plugin.cpp`) and a frontend folder (`frontend/src/<game>/`, components plus `plugin.tsx`). Families of games share code in folders such as `categoryclashshared/` and `undercovershared/`; everything else shared lives in `server/src/shared/`, `frontend/src/shared/` or the `shared/` workspace (only what both sides use). The categories and word lists are in `data/`.

- The server (`create-server.cpp` and `server/src/server/`) and `App.tsx` never reference a specific game; games are found through the game list in `server/src/plugins/games.cpp` and the registry in `frontend/src/plugins/`.
- Games never depend on each other. Code two games need goes in a shared folder, not copied.

## Adding a game

`backend/` (Node + Express) is frozen until it's deleted: it takes only fixes, each in both servers with its failing case in the API suite.

### 1. Server engine

In `server/src/yourgame/yourgame.hpp` and `.cpp`, derive a class from `lancade::Game` (`server/src/plugins/types.hpp`), built from a `GameContext`. It overrides `get_state`, `get_lifecycle_stage`, `join_player`, `get_waiting_on`, `remove_player` and `start_round`, plus whichever others it needs: `submit_word` and `submit_votes` (`not_supported` otherwise), `end_game` (End Game, and running out of players), `update_settings`, `handle_action`, `finish_round`, the category methods (`select_category`, `add_category`, `select_random_category`…) and `get_olympics_result`. An optional method the game lacks returns `std::nullopt`, and the host answers as for a game without it. The destructor replaces `dispose`. Add your state type to `shared/src/types.ts` and its `GameState` union, the source both sides copy, and a C++ struct mirroring it with a `to_json`; `get_state()` returns it without `game` and `games`, which the server adds. The other methods return the payload types in `server/src/shared/api.hpp` (copies of `shared/src/api.ts`: `GameReply`, `WordReply`, `CategoryReply`…), refusing with `ok = false` and a `reason`.

**Time and chance.** Read the time and set timers only through `context.clock()`: `now()`, and `set_timeout`/`set_interval`, which return a `Timer` that cancels when destroyed, so keep them as members. Draw random numbers only from `context.random()` (`next()`, in [0, 1) like `Math.random`, with `shuffle` and `pick_random` in `shared/utils/random.hpp`), never `<random>` or `std::shuffle`. The test host (`lancade-test-server`) moves its clock only on `POST /__test/clock`.

**Lifecycle stage.** `get_lifecycle_stage()` reports one of four stages every game shares (see `GLOSSARY.md`): `lobby`, `playing` (a round, including its voting), `between_rounds` and `complete`. The server and `App.tsx` decide what to show from the stage alone (players see the shared lobby instead of your screen in `lobby`), never from your own phase names. Map phases with an array in your phase enum's order, and test the stage at each step of a real game:

```cpp
/// The lifecycle stage of each phase, in `YourGamePhase`'s order: idle, active, voting, finished.
constexpr std::array<LifecycleStage, 4> kStageByPhase{
    LifecycleStage::lobby, LifecycleStage::playing, LifecycleStage::playing, LifecycleStage::complete};
```

**Joining.** Someone joining while the game is `playing` waits; the server calls `join_player` once the stage leaves `playing`, so your player list is fixed for a round. The ID in the payload is either a current player renaming or a new ID from the server; pass it to `context.player_store()` unchanged.

**Waiting on players.** `get_waiting_on()` returns who the game can't move on without right now (whose turn it is, who hasn't voted), leaving out anyone a timer will move past or whose waiting is part of play. Return nobody outside `playing`. After 15 s the server marks them **inactive** and the Game Master may eject them; a game that waits on nobody can't have players ejected mid-round.

**Ejecting.** The server removes the player from the player store, then calls `remove_player(player_id)`; drop every trace of them (scores, turns) so nothing shows as "Unknown". The store still knows their name for results, and the server broadcasts afterwards.
- Mid-round, carry on without them and re-check what was waiting on them. If the game can't carry on, end the round with no points, go `between_rounds`, return `true`, and set `ejectingEndsRound: true` in the frontend config so the Game Master is warned. Otherwise return `false`.
- If an ejection leaves fewer than `min_players` while the game is underway, the server calls `end_game()` (which must return to the lobby) and awards no medals.
- The server refuses actions from anyone who isn't a current player or the Game Master before they reach your game.

**Tests.** The game's rules are tested through HTTP in `api-tests/games/yourgame/`, including `get_waiting_on()` in each phase and ejecting someone the game waits on. Catch2 tests in `server/tests/yourgame/` cover only what the API suite can't reach, such as one specific random pick (with a stub `Random`). A renamed or removed test updates its entries in `backend/inventory/`, which CI checks.

### 2. Server plugin

```cpp
// server/src/yourgame/plugin.cpp (declared in plugin.hpp)
GameDefinition yourgame_definition() {
  return {
      .id = "yourgame",
      .name = "Your Game Name",
      .about = {.short_name = "Your Game Name",
                .family = std::nullopt,
                .tagline = "One line saying what the game is",
                .how_to_play = {"First short line", "Second short line", "Third short line"},
                .icon = line_icon(R"(<circle cx="12" cy="12" r="8"/>)"),
                .video_url = std::nullopt,
                .medals = true},
      .create = create_game<YourGame>,
  };
}
```

`about` appears on the lobby's game cards, the How to play sheet and the mobile app's home screen; `GET /api/catalogue` serves the enabled games' entries.
- `short_name`: the name alone. A game in a family also sets `family`, with `name` reading `Family: Short name`.
- `tagline` at most 45 characters; `how_to_play` exactly three lines of at most 55.
- `icon`: shapes for a 24×24 line drawing, wrapped by `line_icon`.
- `video_url` (optional): `demo_video(name)`, for a short portrait video at `docs/videos/<name>.mp4` with a still at `<name>.jpg` to show until it's tapped, both shrunk with `scripts/shrink-media.js` (see Full guide), published to `https://ltmdum.github.io` (the only host the Content-Security-Policy allows). Without one, the icon shows instead.

Optional fields: `min_players` (default 1; Start needs this many), `max_players` (counting waiting players; extra joins get `game_full`), `start_countdown` (3-2-1-GO before the round clock, `kStartCountdown`).

The folder's `CMakeLists.txt` adds its sources (`target_sources(lancade_server PRIVATE plugin.cpp yourgame.cpp)`), and `server/src/CMakeLists.txt` adds the folder. Register the definition in `game_list()` in `server/src/plugins/games.cpp`; add the ID to `KNOWN_GAMES` in `scripts/validate-games-config.js` and `EVERY_GAME` in `api-tests/plugins/games-config.ts`, with a `HOLD_UPS` entry beside it in `waiting-players-helpers.ts` (else no case ejects mid-game) and a round in `api-tests/load/rounds.ts` for the scripted players; enable it in `games.config.json` (`{ "id": "yourgame", "displayName": "Your Game Name" }`; the build fails on unknown IDs or an empty list).

### 3. Frontend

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

### 4. Full guide

Add `docs/games/<gameid>.html` (the How to play sheet's **Full guide ›**), following an existing page: title and slogan, player count, captioned screenshots (in `docs/games/screenshots/<gameid>/`) and a rules list. Before committing screenshots or a demo video, run `node scripts/shrink-media.js` (needs ffmpeg): it shrinks new ones to the sizes CI enforces (WebP screenshots 270 px wide, videos and stills 360 px) and relinks the guides.

## Medals

`get_olympics_result()` returns an `OlympicsResult` (`podium`: up to three groups of names, ties sharing a group; `player_count`) or `std::nullopt` before the game ends. The host adds the medals once each time the stage becomes `complete`; later ejections or renames never change them. Build the podium with `build_podium_from_scores(scores)` from `server/src/shared/olympics.hpp`.

- `award_medals(podium, player_count)` there and `awardMedals` in `shared/src/olympics.ts`: Olympic tie rules (two tied for gold means no silver; three means no silver or bronze; two tied for silver means no bronze). A rule change updates both, and the cases in `shared/medal-cases.json` that both check.
- `medalEmojiForPodium(podium, playerCount, name)` in `shared/src/olympics.ts`: the emoji to show before a name (`🥇 Alice`), or `''`.

The lobby shows the tally on its medals card; a complete game with `olympics: true` shows `OlympicsMedals` below it. Telepathy is the only game without medals.

## Shared word pool

Games with `sharesWordPool: true` stop words being reused across games when No repeat words is on. In `context.session()` (`server/src/shared/stores/session-store.hpp`), `word_reuse` (default `true`) says whether it's on and `used_words` (lowercased) holds the words used. While `word_reuse` is `true`, refuse a word already in `used_words` with reason `used_in_previous_game`; after accepting a word, add it. Category games use `refuse_if_used_before` and `remember_used_word` from `categoryclashshared/categoryclash-engine.hpp`. See Quick Fire, Multicat, Last Word Standing or Alphabet Race.

## Standards

- Functions under 80 lines; TSX return blocks under 50. Styling in CSS files only.
- No duplicated code: extract to a shared folder.
- New functions and classes get a JSDoc (TypeScript) or Doxygen (C++) comment; keep the README current.
- New features need tests, and coverage must never drop. Fix bugs and fuzz crashes test-first.
- Coverage minimums: each `vitest.config.ts` and `server/coverage-minimums.json`. `npm run test:coverage` fails below them and raises them when beaten; commit those. CI only enforces them.
- [Conventional commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`…). Changes reach `main` through pull requests, and must pass `npm test` and `npm run build`.
