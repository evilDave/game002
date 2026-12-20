# Design

## Context

See proposal.md for why, and issue #25 for the owner's choices (1c 2a 3a 4a 5a 6a). Today:

- Every tyre mark is drawn into tiles of RGBA pixels by `MarkTiles` (`shared/markRaster.ts`),
  unpremultiplied, each mark blended "source-over" what is there. The game draws a run's marks
  live into its shared-picture layer (`allMarks`), and the server draws the same marks into the
  stored tiles when they are sent (`RecordsService.addMarks`), with the same code.
- The best and record lines are two more `MarkLayer`s over the shared picture, also drawn by
  `MarkTiles`. They are not maintained.
- The ground is painted once at load by `src/render/groundView.ts`, a pass over every pixel at
  10 pixels per metre, the same resolution and pixel grid as the mark tiles. Surface edges are
  soft (`edgeBlendM`) and wander (`edgeWanderM`); the physics' `surfaceAt` has hard edges.
- The server is one Durable Object, `Records`, which builds every track from the game's own track
  list (`server/tracks.ts`) and so can work out the ground anywhere.
- Without a server, the browser keeps the picture as PNG tiles in IndexedDB.

## Goals / Non-Goals

**Goals:**

- The road always shows through its marks, on the shared picture and in the browser's.
- The game and the server limit and fade marks with one piece of code, tested in Vitest.
- No seam where the limit changes at a surface's edge.
- No cost to frame rate while driving.

**Non-Goals:**

- Limiting the best and record lines: they are drawn on their own layers, above the kerbs.
- Changing grass marks: they build up as before.
- Running the crew on the live server by hand (6a); #33 may add that to the admin page.

## Decisions

### 1. Each pixel's surface shares come from the ground's own painting

A new pure module, `src/rules/ground.ts`, takes the sampling out of `groundView.ts`: for a point
it gives the grass patches, how much it is gravel ground, how much shoulder and how much road,
with the same noise, wander and soft edges as today. From these it gives the point's shares of
tarmac and gravel (grass is the rest), mixed the way the colours are mixed. The value noise moves
with it from `src/render/` to `src/rules/`, since the server now needs it.

The shares are kept per mark pixel as two bytes (0 to 255), in tiles laid out like the mark tiles
(`SurfaceShares`, beside `MarkTiles` in `shared/`). Quantising to bytes in one place makes the
game and the server hold exactly the same numbers.

- **In the game** the ground's painting already samples every pixel, so it records the shares as
  it paints: no second pass at load. (When the ground's and the marks' pixels per metre differ,
  the shares are worked out separately; they are both 10 today.)
- **On the server** a tile's shares are worked out the first time the tile is drawn on or
  visited, and kept in memory for the life of the object (512 KB a tile, about 12 MB for the
  first stage's 24 tiles at most).

_Alternative:_ the physics' `surfaceAt`. Simple, but its hard edges would show the limit's change
as a seam a little off the painted edge.

### 2. The most, in the blend

`MarkTiles` takes, optionally, the surface shares and the most for tarmac and gravel. A pixel's
most is `1 − tarmacShare × (1 − tarmacMost) − gravelShare × (1 − gravelMost)`; grass's most is 1.
When blending a mark of opacity `a` over a pixel of opacity `b`:

- if `b` is already at or above the most, nothing changes;
- otherwise, if `b + a(1 − b)` would pass the most, the mark is laid at the opacity that just
  reaches it, `(most − b) / (1 − b)`, so its colour mixes in as far as it goes.

Only the shared picture's `MarkTiles` (the game's `allMarks` and the server's) get the shares.
With no shares, drawing is exactly as before, so the best and record lines are unchanged.

### 3. A visit fades, then applies the most

`MarkTiles.maintain(visits)` goes over every drawn pixel once: its opacity is multiplied by the
share kept, mixed from the surfaces as the most is (`tarmacKeep` and `gravelKeep` each raised to
the number of visits, grass keeps all), rounded down so faint marks do go in the end, then brought
down to the most. Colour bytes are left alone. It returns the tiles it changed. A pixel that is
all grass is never touched.

### 4. The server's schedule is a Durable Object alarm

`Records` sets an alarm when it starts if none is set, for the time now when the crew has never
come (4a: the first visit at once), otherwise for the next visit time. Its `alarm()` runs the
visit and sets the alarm for the next one. Cloudflare retries an alarm that fails.

_Alternative:_ a Cron Trigger. It needs a `scheduled` handler in the Worker that wakes the object
with a request, and a `triggers` entry in `wrangler.jsonc`; the alarm lives where the tiles do,
and its rule (when next) is a pure function that can be tested.

When the next visit falls is a pure function, `nextCrewVisit(now, hour, timeZone)`: the next time
it is `hour`:00 in `Europe/London`, using `Intl` (summer time included).

The time of the last visit is kept in a new `crew` table (one row per track). A visit takes only
the tracks that are due: never visited, or with a visit time passed since their last visit. So a
retried alarm does not fade twice, and a stage added later is visited at once without fading the
others again. The alarm is set for the soonest time a track is due. Running the crew from the dev menu (decision 8) visits
whatever the time.

### 5. The visit on the server runs in the marks queue

`RecordsService.maintain()` goes through every known track's stored tiles: unzip, visit, zip,
save the changed ones under one new version of the track. It waits its turn in the same queue as
`addMarks`, so a send and a visit never draw on the same tile at once. Players pick the faded
tiles up at their next restart, as with other players' marks; after a visit every drawn tile is
new, so the game downloads the whole picture once a day.

### 6. The browser catches up when the game loads

With no server, the game keeps the time of the last visit per track in `localStorage`. On load,
after the browser's picture is restored, it counts the visit times passed since then and runs
that many visits in one go (at most 8, after which nothing of note is left), saving the changed
tiles. With no time kept (the first load after this change) it runs one visit, which brings the
existing marks down to the most at once (4a).

### 7. Kerbs at the corners are a mesh

`src/rules/kerbs.ts` finds the corners: at each centre-line point it measures the turn between the
chords 3 m either side, and a point turning on a radius of `maxRadiusM` or tighter is kerbed,
with `extendM` more either way. `src/render/kerbView.ts` builds one mesh of quads along both
edges at those points, running in from the painted road edge (following its wander), red and
white by distance along the road, each stripe with its own vertices so its colour ends sharply.
Each vertex's opacity is the kerb's opacity times how much the ground there is tarmac, so kerbs
fade out along gravel stretches. It is unlit and see-through, lifted between the shared picture
(0.02 m) and the best line (0.03 m). The settings are in `GROUND_CONFIG.kerb`; tuning them in the
dev menu builds the mesh again.

First built as white edge lines all along the tarmac; the owner's play-test disliked them, and
chose kerbs at the corners only, not full contrast.

_Alternative:_ a see-through layer over the whole map, as the marks are. It would cost a whole
map of fill on every frame for a few thin lines, which matters on phones (#29).

### 8. Running the crew now

The dev menu's "Run the crew now" button asks the local records server to visit (`POST
api/crew`, refused unless clearing is allowed, as on `npm start`), then fetches the changed tiles;
with no server it runs one visit on the browser's picture and saves it. The dev menu's "Track
crew" section tunes the mosts and the shares kept: they apply at once to marks drawn in this
browser; the server keeps its config values.

The new route is added without changing the protocol version: older games never call it.

## Risks / Trade-offs

- A full-picture download each day after the visit: about the same as a first load, once a day.
- A dev tuning the mosts sees live marks differ from the server's until the next fetch. Only in
  the dev menu.
- Unconfirmed: the kerbs' look (0.6 m wide, 1 m stripes, 60% opacity, on bends of 40 m radius or
  tighter, on both edges) and the catch-up limit of 8 visits are the worker's guesses, to be tuned
  in play.
