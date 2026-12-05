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
6. Check the console output for the player and admin invite URLs.
7. Open on your LAN device using the printed invite link:
    - Players: `http(s)://<host-ip>:<port>/p/<player-key>`
    - Admin: `http(s)://<host-ip>:<port>/admin/<admin-key>`

## Development

Run both frontend and backend in development mode with hot reload:
```bash
npm run dev
```

This starts:
- Backend on `http://localhost:<port>` (randomised between 3000–3100 by default)
- Frontend on `http://localhost:5173` (with API proxy to backend)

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

## Admin + Player Access

- Each server start generates a random admin key and a random player key, and prints both as invite URLs to the console.
- Visiting `/admin/<admin-key>` grants admin access. Visiting `/p/<player-key>` grants player access. Both are LAN-only.
- Players pick a unique display name when they join.
- Someone who joins while a round is being played watches it with a "You'll join at the start of the next round" banner, and joins the game when the round ends. Only players in the round see the 3-2-1-GO countdown before it starts. In Telepathy each level is a round, so newcomers are dealt in from the next level, and the final level adjusts to the number of players.
- The admin panel has a "Play this game" toggle (default on). With it on, the admin joins as a player and participates in the round. Once they've joined, the panel shows the name they're playing as, and the form below it changes that name. With it off, the admin spectates: the round UI is visible (current letter, voting, results) but submit and vote controls are hidden. An admin who leaves it on without joining spectates in the same way.
- The admin selects which game to run, changes game settings, and ejects players from the admin panel. The game can only be changed before it starts or once it is complete; End Game stops a game that is underway. While a game is underway, the admin sees who is waiting to join above End Game and can eject them.
- Ejecting mid-game is for players who are holding the game up. During a round, anyone the game has been waiting on for 15 seconds (to submit, vote, give a clue or say they're ready) is listed for the admin as Inactive, and the admin can eject them after confirming. Between rounds, the Inactive list shows players who are offline instead, so the admin can drop them before they are dealt into the next round. Ejecting someone during a round lets the game carry on without them, except in the two Undercover Agent games, where it ends the round with no points and the admin is warned first. Everyone sees who was ejected. Telepathy, Alphabet Race and 5 Letter Word never wait on anyone, so nobody can be ejected from them mid-round.
- Every page tells the host it is still there every 5 seconds. A player or waiting player whose device has been quiet for 15 seconds (often just a locked phone) is marked Offline in the admin's player lists, and comes back online with their next heartbeat. Nobody is removed automatically.
- Only one admin page can be connected at a time. If the admin's device drops off the network without closing its connection, the admin's own page gets straight back in when it returns, and another device can connect once the admin has been silent for 15 seconds.
- If the admin has been silent for 30 seconds while the game needs them (in the lobby, between rounds, once a game is complete, or while someone is holding up a round), players see "The admin may be offline. Tap to take over." Only the first player to tap is put to the admin; everyone else sees "Bob has asked to take over." The admin sees "Bob wants to take over as admin." with Accept and a Decline button counting down 15 seconds. If the admin accepts or doesn't answer in time, Bob becomes the admin: their page opens the admin page with "You're now the admin.", and the old admin link stops working, leading to the player page with "Bob is now the admin." instead. If the admin declines, they stay the admin. Nobody can take over from an admin who is there.
- An ejected player sees "The admin ejected you from the game." above the Join form and can join again. Only current players and the admin can act in a game.
- Player identity persists across game switches via localStorage (`playerId`, `playerName`).
- Rate limiting: 10 failed access attempts from the same IP within 60 seconds block that IP for 60 seconds. A failed attempt is a visit to an invalid invite URL (`/p/<wrong>`, `/admin/<wrong>`, or any unknown path) or an API request with a missing or wrong key.

## Custom Categories

Games that use categories (Category Clash: Quick Fire, Category Clash: Multicat, Last Word Standing, Alphabet Race) support admin-added custom categories. In the admin panel, use the "Add" input below the category selector to add a custom category to the list. Custom categories persist for the duration of the server session.

## Configuration

Environment variables:
- `HOST` (optional): bind address. When not set, the server discovers the private network interfaces and binds to the most likely one. Set this to choose a specific address (e.g., `HOST=192.168.1.5`, or `HOST=127.0.0.1` for local-only testing). It must be a private network or loopback IP address; anything else (including `0.0.0.0`, `::`, hostnames and public addresses) stops the server from starting.
- `PORT` (default: randomised between 3000–3100 on each startup)
- `CLIENT_GRACE_MS` (default `5000`): wait time after the timer ends if a client never reports completion.
- `KEY_LENGTH` (default `8`, minimum `6`): length of the generated admin and player access keys (the random part of the invite URLs).
- `HTTPS_REQUIRED` (default `false`): set to `true` to require HTTPS.
- `HTTPS_KEY_PATH` (default `certs/lan-key.pem`): TLS key path.
- `HTTPS_CERT_PATH` (default `certs/lan-cert.pem`): TLS cert path.
- `FIRST_PLAYER_ADMIN` (default `false`): set to `true` to let the first player become the admin straight away when no admin has connected yet, for a host device that nobody runs the admin page on. Leave it off when the admin shares the player link before opening the admin page, or a player could take the role first.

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

The server tracks failed access attempts per IP address — both visits to invalid invite URLs (e.g. `/p/WRONGKEY`, `/admin/WRONGKEY`, or unknown paths) and API requests with missing or wrong keys. After 10 failed attempts from the same IP, that IP is blocked for 60 seconds (HTTP 429 with `Retry-After` header). Failed attempts are logged to the console.

### Connection Limits

SSE (Server-Sent Events) connections are capped at 5 per IP and 25 globally. A heartbeat is sent every 30 seconds to detect and clean up dead connections. Clients exceeding the per-IP limit receive HTTP 429; when the global limit is reached, new connections receive HTTP 503.

### Security Headers

Every response carries a `Content-Security-Policy` that only allows scripts, styles, fonts and network requests from the LANcade server itself (images may also be inline `data:` URIs), with no plugins, no `<base>` rewriting and no framing. `Referrer-Policy: no-referrer` stops page addresses (which contain access keys) being sent to other sites. `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY` are also set, plus HSTS when `HTTPS_REQUIRED=true`.

### Admin-Only Settings

Clients can't write arbitrary data to the server. The only shared setting outside a game, "allow words from previous games", is read and written through the admin-only `GET`/`PUT /api/admin/word-reuse` endpoint, which accepts only `{ "enabled": true | false }`.
