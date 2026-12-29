# Scripted players

The scripted players of the 10-phone test ([LANcade-beacon#4](https://github.com/ltmdum/LANcade-beacon/issues/4)) play LANcade against any running server (the Pi, the chip or the desktop program) on real time, and time how fast it answers. Each laptop runs up to 5 players, the event streams the server allows one device, over one pool of 11 connections: the C++ server keeps 16 open from a device.

## Running

From `LANcade/`, after `npm ci`:

```bash
LOAD_PLAYER_URL=http://192.168.4.1/p/AB12CD34 LOAD_TAG=b npm run load -w api-tests
```

| Variable | What it sets | Default |
|---|---|---|
| `LOAD_PLAYER_URL` | The server's Player URL, as it prints it at startup | required |
| `LOAD_GAME_MASTER_URL` | The Game Master URL. Give it to one laptop only: that laptop chooses the games and makes every player's moves | none |
| `LOAD_PLAYERS` | Players this laptop joins, 1 to 5 | 5 |
| `LOAD_WAIT_FOR` | On the Game Master laptop: players, on every laptop, to wait for before the first game | `LOAD_PLAYERS` |
| `LOAD_MINUTES` | How long to play | 480 (a soak run) |
| `LOAD_TAG` | Names this laptop's players (`<tag>-1`…) and files: different on each laptop | random |
| `LOAD_OUT` | The folder for the CSV and summary | `api-tests/load/results/` |

**A soak run on 3 laptops.** Start the two laptops without the Game Master URL first, then the Game Master laptop with both URLs and `LOAD_WAIT_FOR=15`, all with the same `LOAD_MINUTES`. Once 15 players have joined, the Game Master laptop plays a round of every game the server offers in turn, and starts over until the time is up, finishing the pass it is on. Its players' pages reload between games, then start the next game's demo video, as do the other laptops' players when the game changes. They stop once their time is up; the Game Master laptop plays on for their players.

## What it measures

Each row of the CSV is one of these measures:

- `move`: how long a move takes to reach each of the Game Master laptop's players, from sending it to the state arriving on that player's event stream. The Game Master laptop sends every move, so one clock times both ends, and only its CSV has moves.
- `page`: a full page load: the player page and every file it links, with every player on the laptop reloading at once.
- `video`: a video start: the first 256 KB of the game's demo video, with every player on the laptop starting it at once. Only a video the server serves is timed: without `OFFLINE_HOST` the videos are on GitHub Pages, and the summary says video starts were skipped.
- `pass`: the start of a pass through the games, on the Game Master laptop: where to read the beacon's free memory.
- `error`: a round, page or video that failed, or a move that never arrived. Any error fails the run.

## Results

Each laptop writes `<start time>-<tag>.csv` as it goes (`time,pass,game,measure,player,ms,detail`), then `<start time>-<tag>-summary.txt`: the count, 95th percentile and maximum of each measure against LANcade-beacon#4's thresholds, the errors, and the verdict. Moves pass within 250 ms at the 95th percentile and 1 s at most, page loads within 5 s and video starts within 2 s. `npm run load` prints the summary, and fails when its verdict does.

The API suite's Node run (`npm run test:node -w api-tests`) runs only `load.test.ts`: a short run against a local Node server. Runs against any other server leave `load/` out.
