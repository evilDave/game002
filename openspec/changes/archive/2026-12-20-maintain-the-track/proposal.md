Issue: #25

# Proposal

## Why

Play-testing found that after a while the tyre marks on the road hide the road itself. Every
run's marks stay forever on one shared picture per track (decision 9), and each new mark is
blended over what is there, so with enough runs a pixel approaches the mark's full colour. After
thousands of runs nobody would see where the road is. The owner likes that marks stay, and wants
a track crew that looks after the road instead of taking the marks away.

## What Changes

The owner's choices on #25 were 1c, 2a, 3a, 4a, 5a and 6a.

- **A most per surface.** A pixel's mark can grow no darker than its surface allows: tarmac 20%
  opacity, gravel 40%, grass with no limit. A mark laid on a pixel already at its most changes
  nothing. Where two surfaces meet, the most is mixed from them exactly as the ground's colours
  are mixed in the soft edge, so no seam shows. The game and the server apply it with the same
  code, so a mark looks the same live as on the shared picture.
- **The crew's visit.** Once a day at 04:00 UK time the crew fades road and gravel marks by 30%
  (grass is left alone) and brings any pixel above its most down to it. On the server this is a
  Durable Object alarm in the records object; each visit makes a new version of the track's
  tiles, so the game picks them up as it does other players' marks.
- **The first visit at once.** The first time the new server starts, the crew visits straight
  away, so the live road reappears without waiting for the night.
- **Without a server** (GitHub Pages, offline) the same most applies, and when the game loads it
  catches up on the visits missed since the last one, in the browser's own picture.
- **Kerbs.** Muted red and white kerbs are painted along both edges of the road at its corners,
  fading out where the road turns to gravel. They are drawn above all tyre marks and under the best and record lines,
  as thin strips of geometry rather than another layer over the whole map.
- **Tuning.** The mosts, the share kept by each visit and the kerbs are in config and in the
  dev menu's "Track crew" section. A "Run the crew now" button runs a visit on the local records
  server or in the browser's picture; the deployed server refuses it, as it refuses clearing.

## Capabilities

### New Capabilities

- `track-maintenance`: the most per surface, the crew's visits on the server and in the browser,
  the kerbs at the corners, and running the crew from the dev menu.

### Modified Capabilities

- `shared-tyre-marks`: marks are no longer kept exactly as laid forever: the crew fades road and
  gravel marks, and a mark adds nothing to a pixel at its surface's most.

## Impact

- `shared/markRaster.ts` gains the most and the visit; a new pure module works out each pixel's
  share of tarmac, gravel and grass, used by the ground's painting, the game and the server.
- `src/render/groundView.ts` paints from the shared surface shares; `src/render/kerbView.ts` draws the kerbs.
- The server: an alarm in `Records`, a visit in `RecordsService`, a small table for when the crew
  last came, and a development-only route to run the crew now.
- The game: the shared picture's layer limits marks; the browser's picture catches up on visits
  when it loads; dev-menu section and button.
- Overlaps: #2 (seeded stages) changes tracks on the server and in the game, and #33 (admin
  actions) adds clearing a stage's marks from the admin page. Whichever merges second rebases.
