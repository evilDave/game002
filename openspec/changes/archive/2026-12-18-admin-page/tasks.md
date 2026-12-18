# Tasks

## 1. The server keeps visits, presence and runs

- [x] 1.1 Write `withVisitor` test-first (IP from `CF-Connecting-IP`, country and city from
      `request.cf`, overwriting any the browser sent) and use it in `server/index.ts`; verify
      with `npm test`
- [x] 1.2 Add the gate count to `TrackInfo`; add `seen`, visits, `last_track` and the `runs`
      table to `RecordsStorage`, `MemoryStorage` and `SqlRecordsStorage` (columns added when
      missing); write the service rules test-first: a keyed request sees the player, `player`
      counts a visit, `here` sets the track, run logs checked and kept with server times; verify
      with `npm test`
- [x] 1.3 Route `POST tracks/<t>/here` and `POST tracks/<t>/log`, with the visitor from the
      headers, test-first in `routes.test.ts` and `handler.test.ts`; verify with `npm test` and
      `npm run typecheck`

## 2. The game sends run logs and the heartbeat

- [x] 2.1 Write `src/rules/runLog.ts` test-first (what to log when a run finishes, restarts or the
      page closes; nothing before "go" or after a logged finish); verify with `npm test`
- [x] 2.2 Send run logs from `Game` (keepalive as the page closes) and the heartbeat every 30
      seconds while racing and visible; verify in the browser (`npm start`) in the network panel

## 3. Admin sign-in and sessions

- [x] 3.1 Write `server/admin.ts` test-first: constant-time password check, the `Lockout` (5 wrong
      in 15 minutes from one IP), sessions made, renewed and expired over 30 days, refused when
      no password is set; verify with `npm test`
- [x] 3.2 Add the `sessions` table, and route `api/admin/session` (GET, POST, DELETE) with the
      cookie and the one-second delay on a wrong password, and refuse every other admin route
      without a session, test-first in `handler.test.ts`; verify with `npm test`
- [x] 3.3 Make `npm start` add `ADMIN_PASSWORD=admin` to `.dev.vars` when missing; verify by
      signing in with `curl` against the local server

## 4. The admin page

- [x] 4.1 Write the overview (counts, tracks, players, online, latest 200 runs, top 50 per track)
      test-first against `MemoryStorage`, then in SQL, routed as `GET api/admin/overview`; verify
      with `npm test`
- [x] 4.2 Add `admin/index.html` and `src/admin/` as a second Vite entry, left out of the Pages
      build: password form, counts and tables, refresh and sign out; verify in the browser at
      `/admin/` on a desktop-sized and a phone-sized window, and that a Pages build has no
      `dist/admin/`

## 5. The dev menu behind the password

- [x] 5.1 Write `isCarTuned` test-first (Car and Surfaces tunables only); at the finish a tuned
      run is not a best on the server or in the browser, and the finish message says so; verify
      with `npm test` and in the browser
- [x] 5.2 Rebase onto #11 once it merges (or build on its `devAccess.ts` if not yet); add the
      `password` access for Cloudflare builds, test-first: `dev` asks the session, then the
      password dialog; kept dev settings applied only once a session is confirmed; verify with a
      Cloudflare-target build served by `wrangler dev`

## 6. Deploying

- [x] 6.1 Pass the GitHub secret `ADMIN_PASSWORD` in the Cloudflare deploy workflow with
      `--secrets-file`, warning when it is empty; describe the admin page, the password and the
      dev menu in README.md; record the decisions in docs/design.md (21 changed, new rows);
      verify `npx prettier --check` passes and the README matches the workflow
- [ ] 6.2 With the owner: add the GitHub secret, deploy from the Actions tab, and try `/admin` and
      the dev menu on the Cloudflare copy

---

**Amended (building):** #11 had not merged when 5.2 was built, so `src/dev/devAccess.ts`,
`src/vite-env.d.ts` and the workflows' `VITE_DEPLOY_TARGET` lines follow #11's design here; rebase
onto #11 when it merges, keeping this change's `password` access. Local checks ran against this
checkout's own server (`wrangler dev --port 8790` serving a `cloudflare` build), because port 8788
belonged to another checkout until #1 merges.
