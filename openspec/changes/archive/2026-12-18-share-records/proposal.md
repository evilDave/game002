# Proposal

## Why

Records live only in each browser, so nobody sees anyone else's times or lines, and a phone and a
computer each keep their own. The owner wants the best times and the tyre marks shared by
everyone who plays, so the ground shows where all players have driven and everyone can chase the
record.

## What Changes

- A small game server on Cloudflare (a Worker with one Durable Object holding its own SQLite
  database) keeps the shared records. Cloudflare also serves the game's files, so the game and
  the server share one address. The GitHub Pages copy carries on without shared records.
- Players are anonymous: each browser makes a secret player key the first time it plays. After
  the first finished run the player is asked for a name (filled in with something like
  "Driver 4821", and skippable), and can change it at any time from the start and finish
  screens.
- A leaderboard per track keeps each player's best time. The start and finish screens show the
  top 10 and the player's own place; the timing panel shows the record and who holds it.
- Each player's best run line is kept on the server. The game draws the player's own best line
  (amber, as now) and the record line in a new colour when someone else holds the record.
- **BREAKING (for records kept so far):** the tyre marks of every run by every player go onto one
  shared picture kept on the server, in place of each browser's own picture. Marks already kept
  in a browser stay there but are no longer shown while the server can be reached. A best time
  kept in the browser is sent once as that player's best.
- The tyre-mark layers are drawn by one shared piece of code that both the game and the server
  use, so the server can add marks to the shared picture without a browser.
- Without the server (the GitHub Pages copy, or no connection) the game keeps working with
  records kept in the browser, as it does today.
- Deploying the server is started by hand from GitHub's Actions tab, after the owner adds a
  Cloudflare token and account id as repository secrets.

## Capabilities

### New Capabilities

- `player-identity`: anonymous players, their secret key, and the name shown for them, which they
  can change at any time.
- `leaderboard`: best times per track and player, the record, the player's own place, and the
  best-run lines of the record and of the player.
- `shared-tyre-marks`: the one picture of every tyre mark laid by every player on a track, how
  marks reach it and how the game shows it.
- `offline-records`: how the game behaves when the server cannot be reached.

### Modified Capabilities

None: there are no specs yet.

## Impact

- New `server/` (the Worker and its Durable Object), `shared/` (code used by both sides: mark
  drawing, segment encoding, names, request shapes), `wrangler.jsonc`, and a second GitHub
  Actions workflow for deploying to Cloudflare.
- `src/render/markLayer.ts` draws through the shared mark-drawing code instead of the canvas's
  line drawing. `src/storage/` gains a server record store beside the browser one.
  `src/game.ts`, `src/hud/`, `src/input/controls.ts`, `src/config/` and `src/main.ts` change for
  names, the leaderboard and the record line.
- `vite.config.ts` runs the server locally beside the game (`wrangler dev`), as in game001.
- Dev dependencies: `wrangler` and `@cloudflare/workers-types` (already installed with
  OpenSpec). No new runtime dependency.
- The owner's Cloudflare account: a Worker named `game002` on the free plan, and two GitHub
  repository secrets.
