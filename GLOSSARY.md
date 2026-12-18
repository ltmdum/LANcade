# LANcade

A party game server for a local network: one device runs it, everyone else joins the games from a browser.

## Language

### People and devices

**Game Master**:
The person running the games from the Game Master page. They choose and start games, and may also play.
_Avoid_: admin, host (that's the device)

**Host**:
The device running the LANcade server, often the Game Master's phone.
_Avoid_: server (in player-facing text), Game Master (that's the person)

**Offline host**:
A host whose network has no internet, so phones on it can't reach the LANcade website or app stores.
_Avoid_: captive portal

**Beacon**:
A dedicated device that a venue uses as an offline host. Players join the beacon's own Wi-Fi network.
_Avoid_: router, hotspot (that's its Wi-Fi network)

**Player**:
Someone who has joined and takes part in the games.
_Avoid_: user, participant (except for "in the current round")

**Waiting player**:
Someone who joined while a round was being played. They become a player when that round ends.
_Avoid_: late joiner, queued player, pending player

**Eject**:
What the Game Master does to take a player or waiting player out of the session. The game carries on without them if it can; otherwise the round ends, or the whole game if too few players are left.
_Avoid_: remove, kick

**Inactive**:
A player who is holding the game up: the game has been waiting on them for longer than a short grace period. They stay in the game until the Game Master ejects them. On screen the Game Master sees them under "Holding up the game".
_Avoid_: idle, away

**Offline**:
A player or waiting player whose device has had no connection to the host for longer than a short grace period, often just a locked phone.
_Avoid_: disconnected, away

**Take over**:
What a player does to become the Game Master when the Game Master may be offline. The Game Master is asked first, and the player becomes Game Master if they agree or don't answer in time.
_Avoid_: hand over, claim Game Master

**Session**:
The players, their medals and any custom categories, from when the server starts until it stops. When the first player to join becomes Game Master, a session also ends once nobody has been connected for a while, and whoever arrives next starts a new one.
_Avoid_: lobby (that's a lifecycle stage), room, session in player-facing text (say party)

**Spectator**:
Someone who can watch the game but isn't in the current round: a Game Master who chose Watching, or a waiting player.
_Avoid_: observer, viewer

### Game flow

**Round**:
One stretch of play. Players can only become part of it at its start. In Telepathy, a level is a round.
_Avoid_: turn

**Lifecycle stage**:
Where the current game is in its run, in terms every game shares: Lobby, Playing, Between rounds or Complete.
_Avoid_: state, status, phase

**Phase**:
A game's own step, such as Telepathy's "lost" or Mind Match's "claiming". Only that game understands it; each phase belongs to one lifecycle stage.
_Avoid_: stage

**Lobby**:
The lifecycle stage before the game starts, while players gather and the Game Master picks settings.

**Playing**:
The lifecycle stage while a round is being played, including any voting within it.

**Between rounds**:
The lifecycle stage after a round ends and before the next one starts, in games with several rounds.

**Complete**:
The lifecycle stage once the game has finished and its results are showing.
_Avoid_: over, finished, results, ended

### Categories

**Custom category**:
A category the Game Master adds during a session. It's offered in every category game until the session ends.
_Avoid_: user category, extra category

### Learning a game

**Full guide**:
A game's page of captioned screenshots and every rule, on the LANcade website or an offline host's own copy.
_Avoid_: tutorial page, guide page

**Demo video**:
A game's short portrait recording of real play, shown wherever its rules are.
_Avoid_: tutorial video
