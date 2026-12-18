# Design

## Context

See proposal.md for why. Today (docs/design.md decisions 9, 10 and 13):

- Every run's marks are drawn with the browser canvas's line drawing onto a layer of 512-pixel
  square tiles at 10 pixels per metre (the first stage is 260 × 200 m: 6 × 4 = 24 tiles), saved
  as PNG images in IndexedDB.
- The best run is kept as a list of mark segments (`MarkSegment`: two end points, darkness and
  surface) and redrawn in amber.
- Records go through the `RecordStore` interface (`src/storage/records.ts`), with one browser
  implementation.

A Cloudflare Worker cannot use a canvas, so the server cannot draw marks the way the game does
today. game001 already runs a Cloudflare Worker with Durable Objects (its stack is in the game
method's reference/stack.md), and the owner's Cloudflare account is set up for it.

## Goals / Non-Goals

**Goals:**

- One drawing routine for marks, used by the game and the server, so the shared picture looks
  exactly like marks drawn live.
- The server stays small, and every piece of its logic is testable in Vitest without Cloudflare.
- `npm start` runs the whole game, server included, with no account.
- Within Cloudflare's free plan.

**Non-Goals:**

- Accounts, sign-in or moving a player between devices.
- Checking that times were really driven (agreed: trust what the game sends, decision 4a).
  Replaying recorded inputs on the server is a possible later step.
- Live updates while driving (marks and times from others appear on restart or reload).
- An admin page or clearing the deployed server's records.
- Limiting request rates. Noted as a risk below.

## Decisions

### 1. Hosting: one Worker serves the game and the server

`wrangler.jsonc` serves the built `dist/` folder as static files and sends `/api/*` to the Worker
first, as in game001. The game calls the server at the relative path `api/…`, so the same build
works on Cloudflare (server found), under `vite` in development (proxied to `wrangler dev`) and on
GitHub Pages (no server: 404, so the game plays offline, as described in the `offline-records`
spec).

_Alternatives:_ keeping GitHub Pages as the main address with the server on another domain would
need cross-site (CORS) headers and two deploys to keep in step. The owner chose one address (5b).

### 2. Storage: one Durable Object with SQLite

A single Durable Object instance (`Records`, named `"records"`) holds everything in its built-in
SQLite database:

- `players(key_hash PRIMARY KEY, name, chosen_name, created_at)`: the SHA-256 of the player key,
  never the key itself, so a leaked database cannot be used to act as a player.
- `bests(track_key, key_hash, time_seconds, line BLOB, achieved_at, PRIMARY KEY(track_key, key_hash))`.
- `tiles(track_key, tile_index, version, pixels BLOB, PRIMARY KEY(track_key, tile_index))`, with
  the pixels gzipped.
- `tracks(track_key PRIMARY KEY, version)`: a counter raised whenever any tile of the track
  changes.

One object runs one request at a time, so adding marks to a tile never loses a concurrent
update. At this game's scale one object is ample. SQLite-backed Durable Objects are on the free
plan and need no extra resource to create, unlike D1 (a database created per account) or R2 (file
storage, which needs a payment card on the account).

_Alternatives:_ D1 plus R2: more setup, and R2 needs a card. An object per track would split the
load but make a rename touch every object. One object can be split later without changing the
specs.

### 3. The shared picture is pixels, merged on the server

Each tile is kept as raw RGBA pixels (512 × 512 × 4 bytes), the same as a canvas `ImageData`.
The game sends its marks as segments, and the server draws them into the tiles with the shared
drawing routine (decision 4). Pixels, not segments, are kept, because the picture's size then
stays fixed however many runs are added, and segments from every run ever would grow without end.

The tile data is gzipped at rest and in transfer, using the `CompressionStream` built into
Workers and browsers. A tile with few marks compresses to a few kilobytes.

_Alternatives:_ one byte of darkness per pixel, with the colour worked out from the ground's
surface when drawn: a quarter of the size, but the game would need to work out the surface for
every pixel (5 million on the first stage), and marks crossing a road edge would change colour.
It can replace RGBA later without changing the specs if downloads grow too large. Merging in the
browser (download, draw, upload) would lose one player's marks whenever two players upload the
same tile together.

### 4. One mark-drawing routine in `shared/`

`shared/markRaster.ts` draws a segment into RGBA tile buffers: for every pixel near the segment,
its coverage is how much of the pixel lies inside a band of the tyre's width with square ends
(edges softened over one pixel, as the canvas does), and the colour is laid over what is there
with ordinary "source-over" blending (non-premultiplied, matching `ImageData`). It is plain
TypeScript, unit-tested, and used by:

- the game's `MarkLayer`, which keeps one buffer per tile, draws into it, and copies changed
  areas to the tile's `DynamicTexture` with `putImageData`;
- the server, when marks arrive.

The best-run and record layers use it too, so all layers look alike. The browser fallback still
saves tiles as PNG images (made from the same canvases) in IndexedDB.

### 5. Segments sent in a compact binary form

Each wheel's marks form a chain: a piece starts where the wheel's last piece ended. So
`shared/segmentCodec.ts` packs segments as chains (little-endian): a chain's start point as two
`Float32` (metres) and its piece count, then for each piece the step from the last point as two
`Int16` in centimetres and one byte holding the surface (2 bits) and darkness (6 bits, 64
levels): 5 bytes a piece. Steps are taken from the rounded previous point, so rounding never
builds up. A minute of driving lays about 17,000 pieces (four wheels, one every 0.35 m), about
85 KB.

Marks go to the server once a run ends (restart or finish), as owner asked, so a short run is one
request. A long run also sends what it has whenever the unsent marks reach about 48 KB (roughly
every 35 seconds of driving), so the unsent marks always fit within the 64 KB browsers allow for
a request that outlives the page (`fetch` with `keepalive`), which is sent when the page closes.
The best line uses the same packing.

### 6. Requests

All under `api/`, JSON unless noted, with the player key in an `X-Player-Key` header wherever a
player is involved. Shapes and paths live in `shared/protocol.ts`.

| Request                                        | Answer                                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `GET health`                                   | `{ ok, protocol }`; the game uses it to decide whether it is online.                              |
| `GET player`                                   | `{ name, chosenName }`; creates the player with a suggested name if new.                          |
| `PUT player/name` `{ name }`                   | The cleaned name, or 400 if refused.                                                              |
| `GET tracks/:key/board`                        | Top 10 `{ name, timeSeconds, you }`, the player's `{ place, timeSeconds }` and the record holder. |
| `GET tracks/:key/lines/record`, `…/lines/mine` | The packed line (binary), or 404.                                                                 |
| `POST tracks/:key/runs?time=…` (binary line)   | `{ best: boolean }`: whether it became the player's best.                                         |
| `POST tracks/:key/marks` (binary segments)     | `{ version }`.                                                                                    |
| `GET tracks/:key/tiles?since=v`                | Binary: the new version, then each tile changed since `v` (index, length, gzipped pixels).        |
| `POST tracks/:key/clear`                       | Only when the `ALLOW_CLEAR` variable is set (local development); otherwise 403.                   |

The server only accepts tracks it knows: it builds the game's track list (`src/level/tracks.ts`,
plain TypeScript) to get each track's key and size, refuses unknown keys, and refuses segments
outside the map. A track's minimum plausible time is its road length divided by 60 m/s.

### 7. Server code split for testing

`server/index.ts` (the Worker: routing, headers) and `server/records.ts` (the Durable Object)
stay thin. The logic sits in plain modules tested in Vitest: request parsing and validation, name
cleaning (`shared/names.ts`), board ranking, best-time replacement and tile merging. Storage goes
through a small `RecordsStorage` interface with an SQLite implementation in the Durable Object
and an in-memory one in tests. The SQL itself is checked by a smoke script against
`wrangler dev` (task 3.6).

### 8. The game's side

- `src/storage/player.ts` keeps the player key (`crypto.randomUUID()`) in `localStorage`.
- `src/storage/serverRecords.ts` talks to the server: board, lines, tiles, runs, names, and a
  marks outbox that sends a run's segments when it ends, or sooner once they reach the size limit
  (decision 5), and keeps failed sends to resend.
- At start, `main.ts` asks `api/health` with a 3-second limit. If it answers, the game runs
  shared; otherwise it uses `BrowserRecordStore` as today. The choice holds for the visit.
- On restart, the game sends the outbox, then fetches changed tiles, the board and the record
  line. The countdown hides the short wait.
- In shared mode, a best kept in IndexedDB is sent once as a run (flag kept in `localStorage`).
- New config: `src/config/server.ts` (the send size limit, timeouts) and the record line's colour in
  `src/config/marks.ts`. New texts in `src/config/texts.ts`.

### 9. Development and deployment

- `vite.config.ts` starts `wrangler dev` beside Vite and proxies `/api` to it, as in game001.
  `.dev.vars` (ignored by git, created by `npm start` if missing) sets `ALLOW_CLEAR=1`.
- Deploying is a workflow started by hand (`.github/workflows/deploy-cloudflare.yml`): the usual
  checks, the build, then `wrangler deploy`, using repository secrets `CLOUDFLARE_API_TOKEN` and
  `CLOUDFLARE_ACCOUNT_ID`. The GitHub Pages workflow is left as it is.
- The game is then played at `https://game002.<account-subdomain>.workers.dev/`.

## Risks / Trade-offs

- [Free-plan CPU limits on a request that merges many segments] → A request carries at
  most about 10,000 pieces (the 48 KB limit). Measure one in `wrangler dev`; if it is too slow,
  lower the limit so long runs send more often.
  Measured on 18 December 2026 with `scripts/smokeServer.ts` against `wrangler dev` on the
  owner's Mac: a 48 KB send (about 9,800 pieces over 18 tiles) took 75 to 165 ms. Measure again
  once deployed.
- [Shared tiles grow as marks fill them, so the first download grows] → Gzip keeps sparse tiles
  small. If loading gets slow, switch to darkness-only pixels (decision 3's alternative) or a lower
  resolution for the shared layer. Neither changes the specs.
- [Anyone can send fake times or flood the picture with marks] → Accepted for now (4a). Basic
  checks refuse impossible times and off-map marks. Replaying inputs on the server, and limits per
  player, are later options.
- [Marks laid while offline, or not yet sent when a phone closes the tab, are lost] → The page-close
  send uses `keepalive`. A few seconds of marks lost now and then is acceptable.
- [A player key lost with the browser's data loses that player's entries] → Accepted with anonymous
  players (3a). The old entries stay on the board under the old name.
- [Records in the browser are no longer shown in shared mode] → The best time is sent once; the
  old marks picture stays in IndexedDB unused, and shows again if the game runs offline.

## Migration Plan

1. Build and check everything locally with `npm start` (no account needed).
2. The owner creates a Cloudflare API token (Workers edit rights) and adds it, with the account
   id, as the game002 repository secrets.
3. Run the deploy workflow from the Actions tab and open the workers.dev address, on a computer and
   the owner's iPhone.

Rollback: re-run the deploy workflow on an earlier commit, or delete the Worker in the Cloudflare
dashboard. The GitHub Pages copy is unaffected throughout.
