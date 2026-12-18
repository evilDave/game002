# game002

A top-down rally time trial where every run you have ever driven stays on the ground as tyre marks, and your best line shows apart from the rest. Built with [Vite](https://vite.dev), TypeScript and
[Babylon.js](https://www.babylonjs.com).

Play it at https://evildave.github.io/game002/.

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
`npm start` adds what `.dev.vars` (ignored by git) lacks: `ALLOW_CLEAR=1`, which lets the dev menu
clear the records, and `ADMIN_PASSWORD=admin`, the local admin password.

Each checkout of the repo (the main one and every worktree) can run `npm start` at once. Vite
takes the first free port from 5173, the records server the first free one from 8788, and its
devtools inspector the first free one from 9229, so each game talks to its own checkout's server.
Under Vite's own addresses, `npm start` prints one line with the game's and the records server's,
for example:

```text
  Game: http://localhost:5174/  Records server: http://localhost:8789/ (inspector port 9230)
```

The port picking is in [scripts/devPorts.ts](scripts/devPorts.ts).

To check the server is up, open `/api/health` at the game's address (such as
<http://localhost:5173/api/health>); it answers `{"ok":true,...}`.

To check every request, run `npx tsx scripts/smokeServer.ts http://localhost:5173` (with Vite's
port) while `npm start` runs. It plays two players against the local server and clears the first
track's records afterwards.

Without the server (for example on GitHub Pages) the game keeps its records in the browser.

## The admin page

At `/admin/` (locally <http://localhost:5173/admin/>, with Vite's port), linked from nowhere: after
the admin password it shows, read only, how many people have played, who is playing now, every
player with their visits and last IP address, country and city, the latest runs, and each track's
leaderboard. The plan is the OpenSpec change in [openspec/changes/archive/2026-12-18-admin-page/](openspec/changes/archive/2026-12-18-admin-page/).
A sign-in lasts 30 days from its last use; five wrong passwords from one address lock it out for 15
minutes. The GitHub Pages copy has no admin page.

## The dev menu

Typing `dev` (or tapping the title five times) shows the Dev button, for tuning the car and
clearing local records.

- Locally (`npm start`) and on GitHub Pages it opens with no password.
- On the Cloudflare copy it opens only for a browser signed in to the admin page; otherwise typing
  `dev` asks for the admin password. Settings kept in the browser apply only once signed in.
- While any car or surface setting differs from its config value, a finish is not a best: no time
  is posted or kept. Its tyre marks are still kept.

Which copy is which is decided when the game is built, from `VITE_DEPLOY_TARGET` (`pages` or
`cloudflare`, set by each deploy workflow; see [src/dev/devAccess.ts](src/dev/devAccess.ts)). A
production build with neither has no dev menu.

## Deployment

There are two copies of the game:

- **Cloudflare, with shared records** (the leaderboard, best lines and everyone's tyre marks).
  Deploying is started by hand: on GitHub, open **Actions → Deploy to Cloudflare → Run workflow**
  ([.github/workflows/deploy-cloudflare.yml](.github/workflows/deploy-cloudflare.yml)). It runs
  the checks, builds, and deploys the game and the records server together with
  `wrangler deploy`. It needs the repository secrets `CLOUDFLARE_API_TOKEN` (a Cloudflare API
  token made from the "Edit Cloudflare Workers" template), `CLOUDFLARE_ACCOUNT_ID`, and
  `ADMIN_PASSWORD`, the admin page's password, which each deploy passes to Cloudflare. Without it
  the deploy warns, and the admin page keeps any password set before, or refuses every sign-in.
  The game is then at `https://game002.<account-subdomain>.workers.dev/`.
- **GitHub Pages, with records kept in each browser.** Every push to `main` runs the same checks
  and the build ([.github/workflows/deploy.yml](.github/workflows/deploy.yml)), then deploys to
  https://evildave.github.io/game002/. If any check fails, the live site is left as it was.

Each copy has the dev menu as [The dev menu](#the-dev-menu) says: behind the admin password on
Cloudflare, open on GitHub Pages.

To roll back the Cloudflare copy, open the Cloudflare dashboard, **Workers & Pages → game002 →
Deployments**, and roll back to an earlier deployment. The records stay as they are: a rollback
changes the code, not the data. Shared records cannot be cleared on Cloudflare; only the local
server allows it.
