# Tasks

## 1. One mark-drawing routine

- [x] 1.1 Add `shared/` to the TypeScript, ESLint and Vitest set-up (included by the game's
      `tsconfig.json`), and verify `npm run typecheck` and `npm run lint` pass with an empty module
      there
- [x] 1.2 Write `shared/markRaster.ts` test-first (design decision 4): a segment drawn into RGBA
      tile buffers covers the pixels within half a tyre width with square ends, softened edges,
      source-over blending, and segments crossing tile edges draw into every tile they touch;
      verify with `npm test`
- [x] 1.3 Make `MarkLayer` draw through `markRaster` into per-tile buffers and copy changed areas
      to the textures, keeping PNG save and restore for the browser store; verify in the browser
      (`npm start`) that marks and the amber line look as before, with no console errors, and
      record the change in docs/design.md

## 2. Server skeleton

- [x] 2.1 Add `wrangler.jsonc` (static `dist/`, `/api/*` to the Worker, the `Records` Durable
      Object with SQLite), `server/index.ts` answering `api/health`, `server/tsconfig.json` and
      the `typecheck` script covering it; verify `npm run typecheck` and `npm run lint` pass
- [x] 2.2 Make `npm start` run `wrangler dev` beside Vite and proxy `/api` to it, creating
      `.dev.vars` with `ALLOW_CLEAR=1` if missing (design decision 9); verify
      `curl localhost:5173/api/health` answers `ok`, and describe running the server in README.md

## 3. Server records

- [x] 3.1 Write `shared/segmentCodec.ts` and `shared/names.ts` test-first (pack and unpack
      segments as chains, 5 bytes a piece; clean names and suggest "Driver NNNN"); verify with
      `npm test`
- [x] 3.2 Write `shared/protocol.ts` (paths, request and answer shapes, protocol number) and the
      server's request parsing and validation test-first: unknown tracks, implausible times,
      off-map segments and oversized bodies refused; verify with `npm test`
- [x] 3.3 Write the players and leaderboard logic test-first against an in-memory
      `RecordsStorage`: new player with a suggested name, rename, best replaced only when faster,
      top 10 with ties by earlier time, the player's own place; verify with `npm test`
- [ ] 3.4 Write the tile-merging logic test-first: marks merged into the right tiles, versions
      raised, `since` returns only changed tiles, gzip round trip; verify with `npm test`
- [ ] 3.5 Implement the `Records` Durable Object (SQLite `RecordsStorage`) and the Worker's
      routing for every request in design decision 6, with clear refused unless `ALLOW_CLEAR`;
      verify `npm run typecheck` passes
- [ ] 3.6 Add `scripts/smokeServer.ts`, which plays two players against the running local server
      (names, runs, board, lines, marks, tiles, clear); verify it passes against `npm start`, and
      time a 48 KB marks request (design risk 1)

## 4. The game uses the server

- [ ] 4.1 Add `src/storage/player.ts` (player key) and `src/config/server.ts`; write the marks
      outbox test-first (sent when a run ends or past the size limit, failed sends kept and
      resent, the page-close send within 64 KB); verify with `npm test`
- [ ] 4.2 Add `src/storage/serverRecords.ts` and the start-up choice between shared and browser
      records by `api/health`; verify in the browser that `npm start` runs shared, and that with
      the server stopped the game plays with browser records as before
- [ ] 4.3 Draw the shared picture: load tiles at start, send marks while driving, and on restart
      send then fetch changed tiles; verify with two browser windows (one private, so a second
      player) that each sees the other's marks after a restart, and that marks survive a reload
- [ ] 4.4 Send finished runs, and send a best kept in the browser once; load and draw the
      player's own best line and the record line in its own colour when someone else holds the
      record; verify with two windows, and record the decisions in docs/design.md

## 5. Names and leaderboard on screen

- [ ] 5.1 Show the record and its holder in the timing panel, and the top 10 with the player's
      own place on the start and finish screens, refreshed after each finish; verify in the
      browser on a desktop-sized and a phone-sized window
- [ ] 5.2 Ask for a name after the first finish (suggested name filled in, skippable), and add a
      name button to the start and finish screens; keys typed into the name do not drive; verify
      by renaming in one window and seeing the new name in the other after a restart, on desktop
      and with simulated touch, and record the decisions in docs/design.md
- [ ] 5.3 Add "Clear shared records" to the dev menu, which only works on the local server;
      verify it clears the local server's picture and board

## 6. Deployment

- [ ] 6.1 Add `.github/workflows/deploy-cloudflare.yml`, started by hand: checks, build,
      `wrangler deploy` with the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets;
      describe deploying and rolling back in README.md; verify the workflow file passes
      `npx prettier --check` and its steps match the README
- [ ] 6.2 With the owner: create the Cloudflare API token and add both repository secrets; verify
      `gh secret list` shows them
- [ ] 6.3 Run the deploy workflow; verify it succeeds, the game loads at the workers.dev address
      with shared records, and the owner plays it on their iPhone

## 7. Whole-game check

- [ ] 7.1 Play the deployed game from a computer and a phone: marks, times, record line and names
      shared both ways, and the GitHub Pages copy still playing offline; update the design
      document's milestones and open questions, and CLAUDE.md's current work

## Workflow follow-up

- Archive the change once the owner has played the deployed game and is happy with it.
