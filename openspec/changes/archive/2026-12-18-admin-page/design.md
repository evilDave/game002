# Design

## Context

See proposal.md for why, and issue #9 for the owner's choices (1a 2a 3a 4a 5c 6a 7a 8a 9a 10a
11a, and the dev-menu scope). Today:

- One Worker (`server/index.ts`) answers `/api/*` by passing the request to one Durable Object,
  `Records`, which keeps everything in its SQLite database (`server/sqlStorage.ts`) through the
  `RecordsStorage` interface; the logic is in `RecordsService`, tested against `MemoryStorage`.
- Players are known by the SHA-256 of their key (`X-Player-Key`). `GET api/player` is made once
  per load of the game; marks, runs and lines carry the key too.
- #11 decides in `src/dev/devAccess.ts` whether a build has the dev menu, from
  `VITE_DEPLOY_TARGET` (`pages`, `cloudflare`, or unset) and whether it runs under the Vite dev
  server.

## Goals / Non-Goals

**Goals:**

- Every new rule (visits, presence, run logs, sign-in, lockout, sessions, tuned check, dev
  access) is plain TypeScript tested in Vitest.
- One request per run and one small request every 30 seconds while racing: within the free plan.
- The admin page is plain HTML and TypeScript, small, and works on a phone.

**Non-Goals:**

- Editing anything from the admin page.
- Checking on the server that a time was driven with the standard car. The tuned check is in the
  game: it keeps a dev's tuned laps off the board, but a determined cheat can still send a time.
- Deleting old data (decided later, 4a), and telling players (5c).
- Several admin accounts: one password.

## Decisions

### 1. The Worker passes the visitor to the records object

`server/index.ts` reads the visitor from the request it receives: the IP from
`CF-Connecting-IP`, and country and city from `request.cf`. It passes them on in headers of its
own (`X-Visitor-Ip`, `X-Visitor-Country`, `X-Visitor-City`), always overwriting any the browser
sent, so a player cannot choose what is kept. A pure function (`withVisitor`) does this and is
tested. Locally `wrangler dev` gives `127.0.0.1`-style addresses and made-up or empty places.

_Alternative:_ reading `request.cf` inside the Durable Object. Whether `cf` survives the hop to the
object is not something we want to depend on, and headers are easy to test.

### 2. What is kept

New columns on `players` (added with `ALTER TABLE` when missing, so the deployed database keeps
its rows): `first_seen`, `last_seen`, `visits`, `last_ip`, `last_country`, `last_city`,
`last_track`. Players made before this change have `first_seen` empty until they next come back,
when it is set; the page shows "before logging" for a missing first visit.

- **Seen:** every request carrying a valid player key sets `last_seen`, `last_ip`, country and
  city (making the player if new, with a suggested name, as today).
- **Visit:** `GET api/player` (made once per load) also adds one to `visits`.
- **Presence:** `POST api/tracks/<track>/here` is the heartbeat. It is a "seen" that also sets
  `last_track`. "Online now" is every player whose `last_seen` is within the last 60 seconds.
- **Runs:** a new table, `runs(id, key_hash, track, started_at, ended_at, ending, time_seconds,
gates_cleared, gates_total, tuned)`, indexed by `ended_at`. `POST api/tracks/<track>/log` with
  JSON `{ ending, elapsedSeconds, gatesCleared, tuned }`. The server sets `ended_at` to its own
  clock and `started_at` to `ended_at - elapsedSeconds` (the game's clock is not trusted).
  `ending` is `finished`, `restarted` or `left`; `time_seconds` is the finish time, kept only for
  `finished`. Values are checked: elapsed 0 to 3600 s, gates 0 to the track's gate count, tuned a
  boolean.

The track's gate count is added to `TrackInfo` (from the built track, as its size already is).

### 3. When the game sends a run log

A run is logged once, when it ends, if it reached "go" (a restart during the countdown is not a
run):

- At the finish: `finished`, with the time.
- On a restart before the finish: `restarted`, with the time driven so far.
- On `pagehide` before the finish: `left`, sent with `keepalive` as the marks are.

A finished run that is then restarted is not logged again. Sending is fire-and-forget: a failed
log is lost, which is acceptable for a log. A small pure module (`src/rules/runLog.ts`) decides
what to log from the run state, and is tested.

### 4. The heartbeat

`src/storage/heartbeat.ts` sends `here` every 30 seconds while the start screen has been left
(`Game.begin`) and the page is visible (`document.visibilityState`), and once straight away on
becoming visible. Under shared records only. Interval and online window are in
`src/config/server.ts` and `server/admin.ts` config. The foyer (#5) should start the same
heartbeat while it is open.

### 5. Signing in

- `POST api/admin/session` with `{ password }`. The server compares SHA-256 digests of the given
  and the true password with a constant-time loop over the bytes. If `ADMIN_PASSWORD` is unset or
  empty, it answers 503 "Admin not set up".
- **Slowing wrong tries:** each wrong try is answered after one second. After 5 wrong tries from
  one IP within 15 minutes, that IP is refused (429) without checking until 15 minutes after its
  latest wrong try. Kept in memory in the records object, which is enough for one owner: a restart
  of the object forgets it. A pure `Lockout` class decides, tested with a fake clock.
- **Session:** a right password makes 32 random bytes, hex. The server keeps the SHA-256 of the
  token in a `sessions(token_hash, expires_at)` table and answers with
  `Set-Cookie: game002_admin=<token>; HttpOnly; Secure; SameSite=Strict; Path=/api/; Max-Age=2592000`.
  Every admin request with a live session moves its expiry to 30 days from now and sends the
  cookie again (10a). Expired sessions are deleted when met. Chrome and Safari accept `Secure`
  cookies on `http://localhost`, so local runs work.
- `GET api/admin/session` answers `{ signedIn }` without refusing, for the game and the page to
  ask. `DELETE api/admin/session` signs out.
- Every other `api/admin/*` route answers 401 without a live session.

_Alternative:_ a signed (HMAC) cookie with no table. A table lets sign-out really end a session
and costs nothing here.

### 6. The admin overview

`GET api/admin/overview` answers everything the page shows in one JSON answer:

- `counts`: players; seen today (since midnight UTC) and in the last 7 days; online now; runs and
  finishes in total and today.
- `tracks`: per known track: version, number of players with a best, record time and holder,
  number of tiles.
- `players`: every player, last seen first: name, the first 8 hex digits of the key hash, first
  and last seen, visits, last IP, country, city, last track, runs, finishes.
- `online`: the players seen in the last minute, with their track.
- `runs`: the latest 200 runs, newest first, with the player's name and hash prefix.
- `boards`: per track, the top 50 bests with name, hash prefix, time and when set.

The service computes it from new `RecordsStorage` queries, tested against `MemoryStorage`.

### 7. The admin page

`admin/index.html` with `src/admin/adminPage.ts` and its own small stylesheet: a second Vite
entry (`build.rollupOptions.input`), with no Babylon.js. It asks `api/admin/session`: signed out
shows a password form; signed in fetches the overview and draws the counts and tables, with a
"Refresh" button and "Sign out". Times show in the browser's local time. Tables scroll sideways on
a phone.

The GitHub Pages build leaves the entry out (`VITE_DEPLOY_TARGET=pages`), so Pages has no admin
page. Under `npm start` it is at `http://localhost:<port>/admin/`. On Cloudflare, `/admin` is
served from `dist/admin/index.html` (static assets; Cloudflare adds the trailing slash).

### 8. The dev menu behind the password

`devMenuAccess` (from #11) gains a third answer: `password` for a `cloudflare` build, where #11
answers `off`. A build with no target stays `off` (fails closed).

- `open` (npm start, Pages): as now.
- `password` (Cloudflare): typing `dev` asks `api/admin/session`. Signed in: the menu opens.
  Signed out: a small password dialog; a right password signs in (the server sets the cookie, so
  the admin page is signed in too) and the menu opens; a wrong one says so, keeping the server's
  slowing. Dev settings kept in the browser are applied only once a session is confirmed: at
  start, only if some are kept, the game asks `api/admin/session` once and applies them if signed
  in. A player with none kept makes no request.
- `off`: no menu.

### 9. A tuned car's finish is not a best

`isCarTuned()` in `src/dev/tunables.ts` is true while any tunable in the `Car` or `Surfaces`
sections differs from its standard value. `Controls` and `Camera` are left out: they change how
the player steers and sees, not what the car can do. At the finish, a tuned run is not a new
best, wherever records are kept: no `POST runs`, no browser best, no new amber line. Its tyre
marks are kept as usual, and its log row says `tuned`. The finish message says the time was not
kept because the car is tuned.

### 10. The password on Cloudflare and locally

- Cloudflare: the deploy workflow writes `{"ADMIN_PASSWORD": …}` from the GitHub secret to a file
  in the runner's temporary folder and passes it to `wrangler deploy --secrets-file`. When the
  secret is empty, the step warns and deploys without it, leaving any password set before in
  place (secrets are never deleted by deploys).
- Locally: `npm start` adds `ADMIN_PASSWORD=admin` to `.dev.vars` when that line is missing.

## Risks / Trade-offs

- **IP addresses are personal data**, kept with no notice to players for now (5c). Recorded in
  docs/design.md, for the owner to revisit.
- **The tuned check is in the game.** Someone who reads the code can still post a time. Server-
  side checking (replaying inputs) remains a later idea.
- **Lockout in memory** resets if Cloudflare restarts the object. With a strong password this is
  acceptable for a one-owner page.
- **#2 and #7 change nearby files** (`server/tracks.ts`, `src/game.ts`); whichever merges second
  rebases.
