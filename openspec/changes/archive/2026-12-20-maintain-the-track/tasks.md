# Tasks

## 1. Surface shares and the most, shared by game and server

- [x] 1.1 Move the value noise to `src/rules/noise.ts`; write `src/rules/ground.ts` test-first
      (the ground's sample at a point: patches, gravel ground, shoulder and road weights, and the
      tarmac and gravel shares from them: all tarmac on the road's middle, all grass far off it,
      mixed across the soft edge); repaint `groundView.ts` from it with no visible change; verify
      with `npm test` and a before-and-after screenshot of the start line
- [x] 1.2 Write `SurfaceShares` in `shared/` test-first (bytes per pixel in tiles like the mark
      tiles, recorded pixel by pixel or worked out per tile from a function, both giving the same
      bytes); verify with `npm test`
- [x] 1.3 Add the most to `MarkTiles` test-first (no darker than the most; a pixel at its most
      unchanged; partial reach mixes colour; mixed at edges; no shares means drawing as before);
      verify with `npm test`
- [x] 1.4 Add `MarkTiles.maintain(visits)` test-first (tarmac and gravel faded by the share kept
      per visit, grass untouched, rounded down, brought down to the most, colour kept, changed
      tiles returned); verify with `npm test`
- [x] 1.5 Add `TRACK_CREW_CONFIG` (`src/config/crew.ts`: mosts, shares kept, visit hour and time
      zone, catch-up limit) and `nextCrewVisit` and `visitsMissed` test-first (`src/rules/crew.ts`,
      across summer time); verify with `npm test`

## 2. The server's crew

- [x] 2.1 Give the server's tracks their surface shares (worked out per tile when first needed)
      and draw sent marks with the most, test-first in `service.test.ts` (the server's pixels equal
      the game's for the same marks); verify with `npm test`
- [x] 2.2 Add the `crew` table to `RecordsStorage`, `MemoryStorage` and `SqlRecordsStorage`, and
      `RecordsService.maintain({ force })` test-first (in the marks queue, one new version per
      track, only tracks due: never visited, or a visit time passed since their last, unless forced); verify with `npm test`
- [x] 2.3 Route `POST api/crew` (refused unless clearing is allowed), test-first in
      `routes.test.ts` and `handler.test.ts`; verify with `npm test`
- [x] 2.4 Set the alarm in `Records` (at once when the crew has never come, else the next visit
      time) and run the visit in `alarm()`; verify on `npm start` that the first start fades the
      local picture and sets the next alarm, and with `npm run typecheck`

## 3. The game

- [x] 3.1 Record the surface shares as the ground is painted and give them to `allMarks` with the
      mosts from config; verify in the browser that tarmac marks stop at the most and grass marks
      build up
- [x] 3.2 Catch up on missed visits when loading the browser's picture, and save it; verify in the
      browser with the last visit time set back three days
- [x] 3.3 Paint the edge lines as a mesh between the shared picture and the best line, from
      `GROUND_CONFIG.edgeLine`; verify in the browser with a screenshot of a busy road and of a
      gravel stretch. **Amended** after the owner's play-test: kerbs at the corners replace the
      edge lines (`src/rules/kerbs.ts`, `src/render/kerbView.ts`, `GROUND_CONFIG.kerb`), and a
      visit keeps 70%, not half
- [x] 3.4 Add the dev menu's "Track crew" section (mosts, shares kept, kerbs, which rebuild
      the kerbs) and "Run the crew now" (local server or browser); verify on `npm start` and with
      the server stopped

## 4. Records and hand-over

- [x] 4.1 Record the decisions in `docs/design.md` (new row; decision 9's "stay forever" qualified)
      and describe the crew in README.md where marks are described; verify `npm run format:check`
- [x] 4.2 Check frame rate on the first stage before and after, and tell #29 if it costs any;
      run the checks and hand over to the owner to tune in play
