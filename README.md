# game002

A top-down rally time trial where every run you have ever driven stays on the ground as tyre marks, and your best line shows apart from the rest. Built with [Vite](https://vite.dev), TypeScript and
[Babylon.js](https://www.babylonjs.com).

Play it at https://game002.davidkclark.workers.dev. The preview of the latest work, with records
kept in the browser, is at https://evildave.github.io/game002/.

## Getting started

Requires Node.js 26 (see [.nvmrc](.nvmrc); `nvm use` picks it up).

```sh
npm install
npm start
```

## Scripts

| Script                      | What it does                                                   |
| --------------------------- | -------------------------------------------------------------- |
| `npm start` / `npm run dev` | Start the game and its local records server                    |
| `npm test`                  | Run the unit tests (`npm run test:watch` to keep them running) |
| `npm run build`             | Type-check and build to `dist/`                                |
| `npm run preview`           | Serve the production build locally                             |
| `npm run typecheck`         | Run the TypeScript compiler, no output                         |
| `npm run lint`              | Lint with ESLint (`lint:fix` to auto-fix)                      |
| `npm run format`            | Format everything with Prettier                                |
| `npm run format:check`      | Check formatting without writing                               |

`npm install` turns on the git hooks in `.githooks/`, which run lint, typecheck, the format check
and the tests before every commit and push.

## The records server

Shared records (the leaderboard, best lines and everyone's tyre marks) are kept by a
[Cloudflare Worker](https://developers.cloudflare.com/workers/) in [server/](server/), with its
settings in [wrangler.jsonc](wrangler.jsonc). Code used by both the game and the server is in
[shared/](shared/). The plan is the OpenSpec change in
[openspec/changes/archive/2026-12-18-share-records/](openspec/changes/archive/2026-12-18-share-records/).

`npm start` runs the server for you: Vite starts Cloudflare's local tool (`wrangler dev`) beside
the game and forwards every request under `/api/` to it, so the game and the server share one
address. Its output appears in the same terminal, and stopping `npm start` stops both. No
Cloudflare account is needed to work locally. The local server keeps its records in `.wrangler/`.
`npm start` passes the local server its settings (`wrangler dev --var`, see
[vite.config.ts](vite.config.ts)), which win over any in a `.dev.vars` file: `ALLOW_CLEAR=1`, which
lets the dev menu clear the records, and `ADMIN_PASSWORD=admin`, so the local admin password is
always `admin`. It also names the local session cookie for this checkout's server, and sends it
without `Secure`, so signing in lasts over plain `http`, through Tailscale too.

Each checkout of the repo (the main one and every worktree) can run `npm start` at once. Vite
takes the first free port from 5173, the records server the first free one from 8788, and its
devtools inspector the first free one from 9229, so each game talks to its own checkout's server.
Under Vite's own addresses, `npm start` prints one line with the game's and the records server's,
for example:

```text
  Game: http://localhost:5174/  Records server: http://localhost:8789/ (inspector port 9230)
```

The port picking is in [scripts/devPorts.ts](scripts/devPorts.ts).

### The track crew

So tyre marks never hide the road, a track crew looks after the tarmac and gravel (the plan is the
OpenSpec change in [openspec/changes/archive/2026-12-20-maintain-the-track/](openspec/changes/archive/2026-12-20-maintain-the-track/)).
Each pixel's marks can grow no darker than its surface allows, and once a day, at 04:00 UK time,
the crew fades them; grass is left alone. On the server a Durable Object alarm brings the crew: at
once the first time the object starts after it was added, then every day. Without a server the
game catches up on missed visits when it loads. The values are in
[src/config/crew.ts](src/config/crew.ts), and the dev menu's "Run the crew now" brings it to the
local server (refused by the deployed one) or to the picture kept in the browser.

To check the server is up, open `/api/health` at the game's address (such as
<http://localhost:5173/api/health>); it answers `{"ok":true,...}`.

To check every request, run `npx tsx scripts/smokeServer.ts http://localhost:5173` (with Vite's
port) while `npm start` runs. It plays two players against the local server and clears the first
track's records afterwards.

Without the server (for example on GitHub Pages) the game keeps its records in the browser.

## The admin page

Signing in as admin happens at `/admin/`, on every copy (locally <http://localhost:5173/admin/>,
with Vite's port, and password `admin`). It has a "Back to game" button, and the game links to it
only from a signed-in admin's foyer (the Admin button). After the admin password it shows how many
people have played, who is playing now, every player with their visits and last IP address,
country and city, the latest runs, and each track's leaderboard, with the admin's actions. The plan
is the OpenSpec change in [openspec/changes/archive/2026-12-18-admin-page/](openspec/changes/archive/2026-12-18-admin-page/).
A sign-in lasts until "Sign out": 30 days from its last use, closing the browser included. Five
wrong passwords from one address lock it out for 15 minutes.

The GitHub Pages copy has no server, so its admin page only signs in and out. Its password is
checked in the browser against a salted hash its build keeps (see
[src/admin/pagesPassword.ts](src/admin/pagesPassword.ts)): enough to keep casual players out, and
its records are only in each browser.

## The dev menu

For tuning the car and clearing local records. It opens only for a browser signed in as admin at
the admin page, on every copy: the foyer then shows a Dev button, and in a race there is one at
the top right. Nobody else sees it. Settings kept in the browser apply only once signed in.

- While any car or surface setting differs from its config value, a finish is not a best: no time
  is posted or kept. Its tyre marks are still kept.

Which copy is which is decided when the game is built, from `VITE_DEPLOY_TARGET` (`pages` or
`cloudflare`, set by each deploy workflow; see [src/dev/devAccess.ts](src/dev/devAccess.ts)). A
production build with neither, or a Pages build without its password, has no dev menu.

## Deployment

There are two copies of the game: the preview on GitHub Pages, which follows `main`, and the
release on Cloudflare, which players are sent to. Merged work is tried on the preview, then
released by hand.

- **Cloudflare, with shared records** (the leaderboard, best lines and everyone's tyre marks).
  Deploying is started by hand: on GitHub, open **Actions → Deploy to Cloudflare → Run workflow**,
  from `main` ([.github/workflows/deploy-cloudflare.yml](.github/workflows/deploy-cloudflare.yml);
  a run from another branch stops at once). It lists the commits it releases (those since its last
  successful run) in the run's summary, runs the checks, builds, and deploys the game and the
  records server together with `wrangler deploy`. It needs the repository secrets
  `CLOUDFLARE_API_TOKEN` (a Cloudflare API token made from the "Edit Cloudflare Workers"
  template), `CLOUDFLARE_ACCOUNT_ID`, and `ADMIN_PASSWORD`, the admin page's password (see
  [Admin passwords](#admin-passwords)), which each deploy passes to Cloudflare. Without it the
  deploy stops before building, and nothing is deployed.
  The game is then at https://game002.davidkclark.workers.dev.
- **GitHub Pages, the preview, with records kept in each browser.** Every push to `main` runs the
  same checks and the build ([.github/workflows/deploy.yml](.github/workflows/deploy.yml)), then
  deploys to https://evildave.github.io/game002/. If any check fails, the preview is left as it
  was. Its records do not matter and cannot reach the shared ones. Its admin password is the
  repository secret `PAGES_ADMIN_PASSWORD`, built in on each push; without it the build warns, and
  this copy has no sign-in and no dev menu.

Each copy has the dev menu as [The dev menu](#the-dev-menu) says: for a signed-in admin only.

### Admin passwords

Each copy's password is in its own file, ignored by git: `secrets/cloudflare.env` (the GitHub
secret `ADMIN_PASSWORD`) and `secrets/pages.env` (`PAGES_ADMIN_PASSWORD`), each one line,
`ADMIN_PASSWORD=…`. In the main checkout, run `npm run secrets:push`: the first time it makes the
missing files from their examples (`secrets/*.example`); fill them in and run it again, and it sets
each secret whose file has a password, with `gh secret set`, never printing one. Then deploy:
Pages takes its password at the next push to `main`, Cloudflare at the next "Deploy to Cloudflare".
Locally the password is always `admin`, with no file.

To roll back the Cloudflare copy, open the Cloudflare dashboard, **Workers & Pages → game002 →
Deployments**, and roll back to an earlier deployment. The records stay as they are: a rollback
changes the code, not the data. Shared records cannot be cleared on Cloudflare; only the local
server allows it. After a rollback, the next deploy's summary still lists the commits since the
last deploy from GitHub, not since the one rolled back to.
