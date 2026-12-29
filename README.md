# <img src="docs/icon.png" alt="" width="36" style="vertical-align: middle; margin-right: 8px;"> LANcade

A LAN-only party game server: everyone in the room plays from their own phone. No accounts, data collection, ads or analytics; nothing leaves your Wi-Fi.

React + TypeScript + Vite + Tailwind frontend and a C++20 server (`server/`), with types shared between them. `backend/`, the Node + Express server the store app still runs, is deprecated and frozen until it's deleted.

## Get the Mobile App

The easiest way to host: the app runs the server on your phone in one tap.

- **[Apple App Store](https://apps.apple.com/us/app/lancade-server/id6794334690)**
- **[Google Play](https://play.google.com/store/apps/details?id=com.lancade.app)**

## Host from a computer

Each build of `main` is published with `lancade-server` for Linux (x86_64 and arm64; Ubuntu 22.04, Debian 12, Raspberry Pi OS bookworm or newer), macOS 13.3 or newer (Apple silicon and Intel) and Windows 10 or newer (x86_64). They need no Node or compiler. Download with `curl`, not a browser, so macOS and Windows don't block the unsigned program:

```bash
curl -LO https://github.com/ltmdum/LANcade/releases/latest/download/lancade-server-linux-x86_64.tar.gz
tar -xzf lancade-server-linux-x86_64.tar.gz
lancade/lancade-server
```

The others, at the same address under their own names, are `lancade-server-linux-arm64.tar.gz`, `lancade-server-macos.tar.gz` and `lancade-server-windows-x86_64.zip`. On Windows the commands are `curl.exe -LO` (PowerShell's `curl` is another command), `tar -xf` and `.\lancade\lancade-server.exe`. `gh attestation verify <file> -R ltmdum/LANcade` checks a download was built by this repo's CI from `main`. Beacons install the Linux arm64 download once it's signed (`lancade-server-linux-arm64.tar.gz.minisig`).

The console prints two invite links: players open `/p/<player-key>`, the Game Master opens `/gm/<game-master-key>`.

## Quick Start

From source. Needs Node.js 18+, CMake 3.28+ and a C++20 compiler (GCC 13, Clang 18, Xcode 26 or Visual Studio 2022); the first build downloads the pinned C++ libraries.

```bash
npm install
npm run build
npm start
```

- `npm start`: the C++ server's release build, `server/build/release/desktop/lancade-server`.
- `npm run dev`: the C++ server on a random port (3000–3100), rebuilt and restarted on each save, and the frontend on `http://localhost:5173` with hot reload.
- `npm test`: all tests. CI runs them, and the checks in `.github/workflows/ci.yml`, on every push to any branch.
- `npm run build` also writes every game's name, tagline, how-to-play lines, icon and player count to `frontend/dist/catalogue.json`.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the architecture and how to add a game.

## Games

| ID | Game | |
|----|------|---|
| `telepathy` | [Telepathy](https://ltmdum.github.io/LANcade/games/telepathy.html) | Place cards in order, without talking |
| `quickfire` | [Category Clash: Quick Fire](https://ltmdum.github.io/LANcade/games/quickfire.html) | One letter, one category, most words wins |
| `multicat` | [Category Clash: Multicat](https://ltmdum.github.io/LANcade/games/multicat.html) | Many categories, one shared letter |
| `lastwordstanding` | [Last Word Standing](https://ltmdum.github.io/LANcade/games/lastwordstanding.html) | Race the clock and survive the votes |
| `fiveletterword` | [5 Letter Word](https://ltmdum.github.io/LANcade/games/fiveletterword.html) | Race to guess the word |
| `mindmatch` | [Mind Match](https://ltmdum.github.io/LANcade/games/mindmatch.html) | Think alike to score |
| `alphabetrace` | [Alphabet Race](https://ltmdum.github.io/LANcade/games/alphabetrace.html) | A word for every letter, A to Z |
| `undercoveragent` | [Undercover Agent](https://ltmdum.github.io/LANcade/games/undercoveragent.html) | Find the imposter |
| `doublebluff` | [Undercover Agent: Double Bluff](https://ltmdum.github.io/LANcade/games/doublebluff.html) | Two clues each, one revealed |
| `tradingexchange` | [Trading Exchange](https://ltmdum.github.io/LANcade/games/tradingexchange.html) | Trade around the hidden sum of all cards |
| `ninedash` | [Nine Dash](https://ltmdum.github.io/LANcade/games/ninedash.html) | Words from a 3×3 grid |

Each name links to the game's full guide. `games.config.json` chooses which games are enabled.

5 Letter Word picks answers from `answer-words-5.json` (2,312 common words) but accepts any guess in `words-5.json` (12,578). Nine Dash seeds its grids from `answer-words-9.json` (6,580), and Undercover Agent picks from `common-words.json` (739 nouns).

## How a party works

- **Access.** Each server start makes a random Game Master key and player key. Only one Game Master page can be connected at once; if its device drops off without closing the connection, the same page gets straight back in, and another device can connect after 15 seconds of silence.
- **Players.** Names are unique and up to 20 characters. Each player keeps one colour on every screen while they stay. Identity survives game switches via `localStorage` (`playerId`, `playerName`).
- **The Game Master's lobby.** Invite (QR code and Share link), their own row with Playing / Watching, everyone else as chips (tap one to eject), medals, and the next game: a card per game to swipe through, each with its video and how to play, then the next game's options and Play button under the cards. Every option has a default, so Play works straight away. Any game can be chosen, but Play waits until it has enough players. Categories can be searched, added (custom ones last for the server session) or picked at random.
- **Players' screens.** Joining shows the game that's up next (or being played) with How to play; once joined, players wait in a lobby with the same game card, the players (Game Master labelled) and medals. The round timer stays on the Game Master's device until the game starts.
- **How to play.** One sheet everywhere: who the game is for, a portrait video beside three short lines, and the full guide. Players open it from the game card, and anyone from **Rules** during a game.
- **Joining mid-game.** Newcomers watch the current round and join when it ends.
- **Presence.** Every page sends a heartbeat every 5 seconds. After 15 seconds of silence a player shows as away (or Offline during a game); nobody is removed automatically.
- **Holding up the game.** During a round, anyone the game has waited on for 15 seconds is listed for the Game Master, who can eject them after confirming; between rounds the list shows offline players. Ejecting ends the round in the two Undercover Agent games (with a warning), and ends the game without medals if too few players are left (also with a warning). Telepathy, Alphabet Race and 5 Letter Word never wait on anyone.
- **Taking over.** If the Game Master's page has sent no heartbeat for 20 seconds while the game needs them, players can ask to take over. The Game Master has 5 seconds to decline; otherwise the first to ask becomes Game Master, and the old Game Master link stops working. With `FIRST_PLAYER_GAME_MASTER=true`, the first player can become Game Master straight away.
- **In an app.** Adding `?inApp` to the Game Master link hides the app-store links.

## Configuration

| Variable | Default | |
|---|---|---|
| `HOST` | best local network: the phone's hotspot first, never mobile data or a VPN | Bind address. Must be a private, loopback or 192.0.2.x (a beacon's hotspot) IP; anything else (including `0.0.0.0`) stops the server starting. |
| `PORT` | random 3000–3100 | Listening port, e.g. `PORT=3000 npm start`. Set one your firewall allows. |
| `KEY_LENGTH` | `8` (min `6`) | Length of the access keys. |
| `CLIENT_GRACE_MS` | `5000` | Wait after the timer ends for a client that never reports in. |
| `FIRST_PLAYER_GAME_MASTER` | `false` | Let the first player become Game Master when no Game Master has connected, for a host device nobody runs the Game Master page on. |
| `RESET_WHEN_EMPTY_MS` | `600000` | With `FIRST_PLAYER_GAME_MASTER=true`, how long the server can be empty before the session starts afresh (same player link). |
| `OFFLINE_HOST` | `false` | For a host whose network has no internet: serves the guides and videos from `docs/` (or `DOCS_DIR`) at `/docs`, hides links that need the internet, and links to the app page for later. |

`lancade-server` reads `frontend/dist`, `data/words`, `docs` and `games.config.json` from the nearest folder at or above it that holds `games.config.json`: the repo, or a download's `lancade/` folder. `STATIC_DIR`, `WORDS_DATA_DIR`, `DOCS_DIR` and `GAMES_CONFIG_PATH` name others.

## Security

- **LAN only.** The server listens on one private, loopback or 192.0.2.x (a beacon's hotspot) address and rejects requests from anything else. With no private network it refuses to start (`NO_LAN_NETWORK`).
- **Rate limiting.** 10 failed attempts (wrong invite links, unknown paths, API calls with a bad key) from one IP within 60 seconds block it for 60 seconds (HTTP 429).
- **Connection limits.** Connections are capped at 16 per IP and 64 in total, and live ones at 5 per IP and 25 in total, with a heartbeat every 30 seconds to clear dead ones.
- **Headers.** The Content-Security-Policy allows scripts, styles, fonts and requests only from the server itself (plus inline `data:` images, and game videos and their stills from `https://ltmdum.github.io`), with no plugins or framing. Also `Referrer-Policy: no-referrer` (links contain keys), `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY`.
- **Settings.** The only shared setting outside a game, No repeat words, is written through `PUT /api/game-master/word-reuse`, which accepts only `{ "enabled": true | false }`.

## Privacy, feedback and licence

The [privacy policy](https://ltmdum.github.io/LANcade/privacypolicy.html) and [feedback form](https://ltmdum.github.io/LANcade/feedback.html) are published from `docs/`. The MIT licence covers the server source only; see [NOTICE.md](NOTICE.md) for the app and branding.
