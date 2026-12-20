# The racer

A dev tool that finds a fast line through a stage and drives it in the real game, to set the best
time on each stage as it becomes available. Its runs go on the shared leaderboard as "Claude".

It is plain TypeScript run with Node (through `tsx`), importing the game's own rules and config
from `src/`, so it always drives the current physics, and the typecheck catches a game change
that breaks it. It uses no network and no Claude API.

## 1. Find a line

```sh
npm run racer -- <stage> [--iterations <tries>] [--searches <count>] [--seed <n>] [--fresh]
```

`<stage>` is the stage's `id` in `src/level/tracks.ts` (`first`, `second`, …). Several searches
run at once, one process each (5 by default, 3000 tries each: 5 to 10 minutes). Every 10 seconds it
prints each search's score and the best so far; it saves each new best as it finds it, so it can be
stopped at any time. It ends with the predicted time.

A stage's best line is kept in `lines/<track key>.json` (see below), and the next search carries on
from it. `--fresh` starts again from smoothed lines, keeping the saved line unless something
faster turns up. The gains from searching on fall to hundredths of a second after a few runs.

To look at the line without the game:

```sh
npm run racer:picture -- <stage>     # writes tools/racer/out/<stage>.png
```

The ground by surface, the gates in yellow (the finish white), the line in blue, and the path the
car drove: dark to white with speed while accelerating, red braking, orange coasting, magenta on
the handbrake.

## 2. Try it on the local game

1. `npm start` in this checkout, and open the game in the agent Chrome.
2. `npm run racer:serve`, which prints its address (`http://127.0.0.1:8770` or the next free port).
   It reads each stage's saved line afresh on every request, but loads the racer's own code once:
   restart it after changing that code, or the page drives a line built the old way.
3. In the foyer, choose the stage. In the page's console:

   ```js
   run = await (await import('http://127.0.0.1:8770/browser/racer.js')).drive('first');
   ```

   It starts the race itself (Enter from the foyer, R in a race), and drives. Watch `run.status`
   (`countdown`, `driving`, then `done`, or `failed` with `run.error`); `run.stop()` lets go of
   the keys. The game shows the time at the finish. The offline time and the game's agree to
   within about 0.05 s.

The page is driven only through key presses on `window`, so the game sees a player. The bot reads
the car from Babylon's scene after each frame and keeps its own copy of what the game works out
from the keys (the arrow keys' steering, and how many physics steps ran).

Keep the game's window in front and uncovered while it drives. Chrome slows or pauses the frames
of a window it cannot see, and the line was only tried at 60 frames a second and up: `drive`
measures the frame rate first and will not start under 50, and `run.slowFrames` counts frames
longer than 1/30 s during the drive (a pause costs no time, as the game's clock stops too, but a
run of slow frames drives off the line). If the window loses focus, the game lets go of every key;
the bot presses them again on the next frame.

`drive` returns as soon as the race starts, so a stage longer than the console tool's time limit
is no trouble: read `run.status` again afterwards.

## 3. Drive the live game

Only when the owner asks. Every live attempt leaves its tyre marks on the shared ground for good,
so drive only a line already proven offline and on the local game. The steps are the same as on
the local game, at https://game002.da5id.workers.dev in the agent Chrome: Chrome lets an https
page load from `127.0.0.1`. After a new best the game asks for a leaderboard name; it is set once
in the foyer (✎) to "Claude" for the agent Chrome's player on that site.

## The saved line: `lines/<track key>.json`

One file per stage, named by its track's key (`Track.key`), and used only while the stage's key is
still that one. When a stage's road changes, its key changes and a new search starts afresh; saving
the new file removes the old one. The game can read the file to draw the racing line (#56).

| Field          | What it is                                                                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `format`       | `1`. A file of another format is ignored.                                                                                                                                                        |
| `stage`        | The stage's `id` in `src/level/tracks.ts`.                                                                                                                                                       |
| `trackKey`     | The track's key the line was found on.                                                                                                                                                           |
| `timeS`        | The predicted time: the worst over the frame timings, seconds.                                                                                                                                   |
| `timesS`       | The time at each frame timing in `config.ts` (60 fps steady, 60 ±30 %, 120 ±30 %, 144 ±20 %), seconds.                                                                                           |
| `saved`        | When the line was found, ISO date and time.                                                                                                                                                      |
| `knotSpacingM` | Distance along the centre line between knots, metres.                                                                                                                                            |
| `solution`     | What the search tunes: `offsetsM` (the line's distance left of the centre line at each knot, metres; right is negative), `speedScales`, `handbrake` (on where above 0) and `bot` (its settings). |
| `path`         | The path the bot's car drove offline at 60 fps, from the start signal to the finish, as columns of the same length: one point every metre, and one wherever the keys held change.                |

`path`'s columns:

| Column       | What it is                                                         |
| ------------ | ------------------------------------------------------------------ |
| `x`, `y`     | The car's centre, metres east and north, in the track's own frame. |
| `timeS`      | Seconds since the start signal.                                    |
| `speedMps`   | The car's speed, metres per second.                                |
| `accelerate` | 1 where the bot holds the accelerator from this point, else 0.     |
| `brake`      | 1 where the bot holds the brake from this point, else 0.           |
| `handbrake`  | 1 where the bot holds the handbrake from this point, else 0.       |

## How it works

- **The offline copy** (`sim.ts`) builds the stage with the game's `buildTrack` and steps it with
  `stepRun`, as `Game.frame` does: frames of the timing's length (capped at `maxFrameSeconds`), the
  arrow keys' steering moved on by the game's own `Steering`, then fixed physics steps from an
  accumulator. The bot sees the car after each frame, working out its velocity from how far it
  moved, as the page must, and its keys act from the next frame.
- **The bot** (`driver.ts`, which imports nothing, so the page runs the same code) steers by pure
  pursuit from where the car will be once the steering catches up, plus a pull back to the line,
  held as left and right key presses around the steering it wants. It keeps to a speed plan from
  the line's bends and the grip of the ground under it, braking when the plan ahead needs it, and
  pulls the handbrake on stretches the line marks.
- **The line** (`line.ts`) is the centre line moved sideways at knots every 12 m, with Catmull-Rom
  curves between them, and a speed scale and a handbrake value at each knot. A stage with no saved
  line starts from the road smoothed within a corridor, narrower at gates.
- **The search** (`search.ts`) is a (1+1) search: it makes one random change at a time (a smooth
  bump to the offsets, speed scales or handbrake, or one of the bot's settings) and keeps it unless
  it does worse. A line scores its **worst** time over four frame timings, so it holds up in a real
  browser, and is penalised for crossing a gate within 1.8 m of a post.
- **In the page** (`browser/`), the bot finds Babylon's `EngineStore` among the page's scripts (the
  one holding `_LastCreatedScene`, which in a built copy sits in a chunk whose name changes with
  every build), imported by the same address so it is the same module, and takes its scene. It
  reads the `car` node after each frame (`position.x` is x, `position.z` is y, the heading is
  `π/2 − rotation.y`) and presses keys with `keydown` and `keyup` events on `window`.
- The racer's own settings are in `config.ts`.
