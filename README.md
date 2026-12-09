# <img src="docs/icon.png" alt="" width="36" style="vertical-align: middle; margin-right: 8px;"> LANcade

Lightweight LAN-only party game server with a React + TypeScript frontend and Express backend.

No accounts, no data collection, no ads, no analytics. The server runs entirely on your local network, nothing leaves your WiFi. Designed to bring people together in the same room for sociable, fun party gaming.

## Get the Mobile App

The easiest way to host is the mobile app. Install it and the built-in LAN server starts in one tap, ready for you to pick a game. No Node.js, no setup, fully portable. Grab it from your store:

- **[Apple App Store](https://apps.apple.com/us/app/lancade-server/id6794334690)**
- **[Google Play](https://play.google.com/store/apps/details?id=com.lancade.app)**

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, TailwindCSS
- **Backend**: Node.js, Express, TypeScript
- **Shared**: TypeScript types shared between frontend and backend

## Quick Start

1. Install Node.js (v18+ recommended).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Build all packages:
   ```bash
   npm run build
   ```
4. Decide HTTP vs HTTPS:
   - HTTP (default): no additional setup needed.
   - HTTPS: create certs in `certs/` and run with `HTTPS_REQUIRED=true`.
5. Start the server:
   ```bash
   npm start
   ```
6. Check the console output for the player and Game Master invite URLs.
7. Open on your LAN device using the printed invite link:
    - Players: `http(s)://<host-ip>:<port>/p/<player-key>`
    - Game Master: `http(s)://<host-ip>:<port>/gm/<game-master-key>`

## Development

Run both frontend and backend in development mode with hot reload:
```bash
npm run dev
```

This starts:
- Backend on `http://localhost:<port>` (randomised between 3000–3100 by default)
- Frontend on `http://localhost:5173` (with API proxy to backend)

`npm run build` builds everything and also writes `frontend/dist/catalogue.json`: every game's name, tagline, how-to-play lines, icon and player count, so an app that bundles the server (like the mobile app) can show the games before the server starts.

## Testing

Run all tests (backend and frontend):
```bash
npm test
```

A CI workflow (`.github/workflows/ci.yml`) runs `npm ci` → `npm run build` → `npm test` on every push to `main` and every PR targeting `main`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for architecture, code standards, testing guidelines, project structure, and step-by-step instructions for adding a new game.

## Available Games

| Game ID        | Name             | Description                                       |
|----------------|------------------|---------------------------------------------------|
| `telepathy` | [Telepathy](https://ltmdum.github.io/LANcade/games/telepathy.html) | Place cards in ascending order without skipping others    |
| `quickfire` | [Category Clash: Quick Fire](https://ltmdum.github.io/LANcade/games/quickfire.html) | One letter, one category, most words wins |
| `multicat` | [Category Clash: Multicat](https://ltmdum.github.io/LANcade/games/multicat.html) | Multiple categories, one shared letter            |
| `lastwordstanding` | [Last Word Standing](https://ltmdum.github.io/LANcade/games/lastwordstanding.html) | Race the clock and survive the votes              |
| `fiveletterword` | [5 Letter Word](https://ltmdum.github.io/LANcade/games/fiveletterword.html)    | Race to guess the 5-letter word                   |
| `mindmatch`   | [Mind Match](https://ltmdum.github.io/LANcade/games/mindmatch.html)       | Match minds with your fellow players              |
| `alphabetrace` | [Alphabet Race](https://ltmdum.github.io/LANcade/games/alphabetrace.html)  | A race through all 26 letters                     |
| `undercoveragent` | [Undercover Agent](https://ltmdum.github.io/LANcade/games/undercoveragent.html) | Find the imposter among you                    |
| `doublebluff` | [Undercover Agent: Double Bluff](https://ltmdum.github.io/LANcade/games/doublebluff.html) | Two clues each, one revealed — find the impostor |
| `tradingexchange` | [Trading Exchange](https://ltmdum.github.io/LANcade/games/tradingexchange.html) | Trade around the hidden sum of all cards        |
| `ninedash` | [Nine Dash](https://ltmdum.github.io/LANcade/games/ninedash.html) | Build words from a 3x3 grid of jumbled letters          |

Each game has a dedicated tutorial page with detailed rules, gameplay explanation, and screenshots.

Games are configured via `games.config.json` in the project root. See [CONTRIBUTING.md](CONTRIBUTING.md) for the config format and instructions on adding or removing games.

### Word Lists

| Game | Full Dictionary (guess validation) | Curated Pool (target/seed words) |
|------|-----------------------------------|----------------------------------|
| 5 Letter Word | `words-5.json` — 12,578 words | `answer-words-5.json` — 2,312 common words |
| Nine Dash | (grid-based word formation) | `answer-words-9.json` — 6,580 common words |
| Undercover Agent | — | `common-words.json` — 739 everyday nouns |

Target words for **5 Letter Word** and seed words for **Nine Dash** are drawn from curated pools to avoid obscure vocabulary. The full `words-5.json` dictionary is still used to validate player guesses in 5 Letter Word, so no legitimate word is blocked.

## Game Master + Player Access

- Each server start generates a random Game Master key and a random player key, and prints both as invite URLs to the console.
- Visiting `/gm/<game-master-key>` grants Game Master access. Visiting `/p/<player-key>` grants player access. Both are LAN-only.
- Players pick a unique display name of up to 20 characters when they join; long names end in "…" where space is tight. Each player is shown in their own colour, the same on every screen (lobby, medals, scoreboards and results), for as long as they stay.
- Someone who joins while a round is being played watches it with a "You'll join at the start of the next round." banner, and joins the game when the round ends. Only players in the round see the 3-2-1-GO countdown before it starts. In Telepathy each level is a round, so newcomers are dealt in from the next level, and the final level adjusts to the number of players.
- The Game Master page opens on the lobby:
  - **Invite friends** opens in place into a QR code of the player link, "Must be on the same Wi-Fi" and **Share link** (the phone's share sheet inside the LANcade app; in a browser, the system share sheet where there is one, or else a copy of the link, which works on the server's plain-http pages too). It starts open while the Game Master is the only one there. With `FIRST_PLAYER_GAME_MASTER=true` the host screen shows the QR code instead, so the lobby leaves it out.
  - The Game Master's own row shows their name, with a pencil to change it, and **Playing** / **Watching** (Playing by default). A Game Master who plays but hasn't joined types their name there. Watching takes them out of the players: the round is visible (current letter, voting, results) but submit and vote controls are hidden.
  - Everyone else is a chip in their colour, marked "away" when their device has gone quiet. Tapping a chip shows an **Eject** button in a bubble under that row, pointing at them.
  - Once anyone has a medal, a medals card lists the winners, most golds first. People who have left keep their medals and are shown faded.
  - The next game card shows the game's icon and name, **Change** to pick another, and a one-line summary of its options with **Options** to change them.
  - **Change** opens a grid of the enabled games, each with its icon, tagline, how many players it needs and whether it awards medals. Games that need more players than are here are dimmed. Tapping a card opens the game's How to play sheet with **Play <game>**.
  - **Options** opens the next game's options as a list of rows. Every game starts with sensible defaults, so the Game Master can press Start without touching anything. Times and choices open a wheel under their row (minutes 0–10, seconds in steps of 5). Categories open their own screen, with search, "Add" for a category that isn't there, and **Surprise me**. Games that share the word pool have a **No repeat words** switch: "Words from earlier games can't be used again".
  - **Start** sits at the end, with what's still missing underneath (e.g. "Quick Fire needs 1 more player").
- The player link opens on **Join the party**: a name box, **Join**, and a card for the game that's **Up next** (or **Being played now** once a game is going), with its icon, tagline, the options players can know and **How to play**. The round timer isn't among them: it stays on the Game Master's device until the game starts.
- Once joined, players wait in the lobby until the Game Master starts: "Waiting for the Game Master to start", "The games are better with sound on 🔊", the next game card, their own row with a pencil to change their name, everyone else as chips in their colours with the Game Master labelled, and the medals card. Only the Game Master has Playing / Watching.
- **How to play** is one sheet wherever a game is explained: the game's icon, how many can play and whether it awards medals, a portrait video of the game beside three short lines on how to play, and **Full guide ›**, which opens the game's tutorial page. Tapping the video plays it almost full screen. Without a video, or without internet, the video space shows the game's icon. Players open it from **How to play** on the game card while they join or wait, and anyone can open it from **Rules** in the corner once a game is going.
- The game can only be changed before it starts or once it is complete; End Game stops a game that is underway. While a game is underway, the Game Master sees who is waiting to join above End Game, as chips in their colours like the lobby; tapping one shows **Eject**, which ejects them straight away.
- Ejecting mid-game is for players who are holding the game up. During a round, anyone the game has been waiting on for 15 seconds (to submit, vote, give a clue or say they're ready) is listed for the Game Master under **Holding up the game**, and the Game Master can eject them after confirming. Between rounds, that list shows players who are offline instead, so the Game Master can drop them before they are dealt into the next round. Ejecting someone during a round lets the game carry on without them, except in the two Undercover Agent games, where it ends the round with no points and the Game Master is warned first. Everyone sees who was ejected. If an ejection leaves too few players for the game, the game ends without medals and everyone goes back to the lobby; the Game Master is warned first. Telepathy, Alphabet Race and 5 Letter Word never wait on anyone, so nobody can be ejected from them mid-round.
- Every page tells the host it is still there every 5 seconds. A player or waiting player whose device has been quiet for 15 seconds (often just a locked phone) is marked "away" in the lobby and Offline in their lists during a game, and comes back online with their next heartbeat. Nobody is removed automatically. The Game Master page's heartbeat also says which player the Game Master plays as, so everyone's lobby can label them.
- Only one Game Master page can be connected at a time. If the Game Master's device drops off the network without closing its connection, the Game Master's own page gets straight back in when it returns, and another device can connect once the Game Master has been silent for 15 seconds.
- If the Game Master's page has sent no heartbeat for 20 seconds while the game needs them (in the lobby, between rounds, once a game is complete, or while someone is holding up a round), players see a card in place of "Waiting for the Game Master to start": "The Game Master may be offline", "Sam hasn't been seen for a while. You can take over so the games carry on." and **Take over as Game Master**. Only the first player to tap it is put to the Game Master, and their button shows "Asking the Game Master…"; everyone else sees "Bob has asked to take over." The Game Master sees "Bob wants to take over as Game Master." with Accept and a Decline button counting down 5 seconds. If the Game Master accepts or doesn't answer in time, Bob becomes the Game Master: their page opens the Game Master page with "You're now the Game Master.", and the old Game Master link stops working, leading to the player page with "Bob is now the Game Master." instead. Either notice fades away after 5 seconds. If the Game Master declines, they stay the Game Master. Nobody can take over from a Game Master who is there.
- With `FIRST_PLAYER_GAME_MASTER=true`, until someone becomes the Game Master, players see "No Game Master yet", "The Game Master picks the games and starts each round for everyone." and **Become the Game Master**, and the game card is headed **First game**. The first to tap it becomes the Game Master straight away.
- An ejected player sees "The Game Master ejected you from the game. You can join again." in red on the join screen.
- While the connection to the host is lost, a thin bar across the top of the page says "Lost connection to the host. Reconnecting…". Only current players and the Game Master can act in a game.
- Player identity persists across game switches via localStorage (`playerId`, `playerName`).
- An app that shows the Game Master page itself (like the mobile app) adds `?inApp` to the link, and the page then leaves out the app-store links.
- Rate limiting: 10 failed access attempts from the same IP within 60 seconds block that IP for 60 seconds. A failed attempt is a visit to an invalid invite URL (`/p/<wrong>`, `/gm/<wrong>`, or any unknown path) or an API request with a missing or wrong key.

## Custom Categories

Games that use categories (Category Clash: Quick Fire, Category Clash: Multicat, Last Word Standing, Alphabet Race) support custom categories added by the Game Master. In the next game's options, open the categories, type the new category's name and tap "Add". Custom categories persist for the duration of the server session.

## Configuration

Environment variables:
- `HOST` (optional): bind address. When not set, the server discovers the private network interfaces and binds to the most likely one. Set this to choose a specific address (e.g., `HOST=192.168.1.5`, or `HOST=127.0.0.1` for local-only testing). It must be a private network or loopback IP address; anything else (including `0.0.0.0`, `::`, hostnames and public addresses) stops the server from starting.
- `PORT` (default: randomised between 3000–3100 on each startup)
- `CLIENT_GRACE_MS` (default `5000`): wait time after the timer ends if a client never reports completion.
- `KEY_LENGTH` (default `8`, minimum `6`): length of the generated Game Master and player access keys (the random part of the invite URLs).
- `HTTPS_REQUIRED` (default `false`): set to `true` to require HTTPS.
- `HTTPS_KEY_PATH` (default `certs/lan-key.pem`): TLS key path.
- `HTTPS_CERT_PATH` (default `certs/lan-cert.pem`): TLS cert path.
- `FIRST_PLAYER_GAME_MASTER` (default `false`): set to `true` to let the first player become the Game Master straight away when no Game Master has connected yet, for a host device that nobody runs the Game Master page on. Leave it off when the Game Master shares the player link before opening the Game Master page, or a player could take the role first.
- `RESET_WHEN_EMPTY_MS` (default `600000`, 10 minutes): with `FIRST_PLAYER_GAME_MASTER=true`, how long nobody can be connected before the session resets, as if the server had just started. Players, medals, custom categories and the Game Master are forgotten, the default game is selected, and the next person to join can become the Game Master. The player link stays the same.

## HTTPS Setup (Optional)

To avoid browser warnings, generate a trusted LAN certificate and install the local CA on each device. Using mkcert is the simplest option:

1. Install mkcert and run `mkcert -install`.
2. From this repo, generate a cert for your LAN IP and localhost:
   ```bash
   mkdir -p certs
   mkcert -key-file certs/lan-key.pem -cert-file certs/lan-cert.pem \
     <your-lan-ip> localhost 127.0.0.1
   ```
3. Copy the mkcert root CA to each device and trust it (see mkcert docs).

## Privacy & Feedback

- **Privacy policy**: Published at `https://ltmdum.github.io/LANcade/privacypolicy.html` — covers no data collection, local-only gameplay, Google Play Billing handled by Google, Apple App Store billing handled by Apple.
- **Feedback page**: `docs/feedback.html` — embeds a Google Form (categories: Bug, Feature Request, Suggested Improvement, Other) plus a link to GitHub Issues for users with accounts. Published alongside the privacy policy at `https://ltmdum.github.io/LANcade/feedback.html`.
- **Distribution notice**: `NOTICE.md` clarifies that the MIT license covers server source code only — the mobile app build, branding, and assets may not be redistributed on app stores.

## Security

### LAN-Only Safety

The server only ever listens on a single private network (or loopback) address, never on every network. It binds to the best private interface discovered at startup, or to `HOST` when set (which must itself be a private or loopback IP). If there is no private network, the server refuses to start with a `NO_LAN_NETWORK` error asking you to connect to Wi-Fi or turn on a hotspot. Requests from non-private addresses are also rejected, as defence in depth.

### Rate Limiting

The server tracks failed access attempts per IP address — both visits to invalid invite URLs (e.g. `/p/WRONGKEY`, `/gm/WRONGKEY`, or unknown paths) and API requests with missing or wrong keys. After 10 failed attempts from the same IP, that IP is blocked for 60 seconds (HTTP 429 with `Retry-After` header). Failed attempts are logged to the console.

### Connection Limits

SSE (Server-Sent Events) connections are capped at 5 per IP and 25 globally. A heartbeat is sent every 30 seconds to detect and clean up dead connections. Clients exceeding the per-IP limit receive HTTP 429; when the global limit is reached, new connections receive HTTP 503.

### Security Headers

Every response carries a `Content-Security-Policy` that only allows scripts, styles, fonts and network requests from the LANcade server itself (images may also be inline `data:` URIs, and the games' videos may come from the LANcade website at `https://ltmdum.github.io`), with no plugins, no `<base>` rewriting and no framing. `Referrer-Policy: no-referrer` stops page addresses (which contain access keys) being sent to other sites. `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY` are also set, plus HSTS when `HTTPS_REQUIRED=true`.

### Game Master Settings

Clients can't write arbitrary data to the server. The only shared setting outside a game, "No repeat words" (`enabled: true` blocks words from earlier games), is read and written through the Game Master's `GET`/`PUT /api/game-master/word-reuse` endpoint, which accepts only `{ "enabled": true | false }`.
