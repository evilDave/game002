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
[openspec/changes/share-records/](openspec/changes/share-records/).

`npm start` runs the server for you: Vite starts Cloudflare's local tool (`wrangler dev`, on port 8788) beside the game and forwards every request under `/api/` to it, so the game and the server
share one address. Its output appears in the same terminal, and stopping `npm start` stops both.
No Cloudflare account is needed to work locally. The local server keeps its records in
`.wrangler/`, and `npm start` creates `.dev.vars` (ignored by git) to let the dev menu clear them.

To check the server is up, open <http://localhost:5173/api/health> (or whichever port Vite
reports); it answers `{"ok":true,...}`.

To check every request, run `npx tsx scripts/smokeServer.ts http://localhost:5173` (with Vite's
port) while `npm start` runs. It plays two players against the local server and clears the first
track's records afterwards.

Without the server (for example on GitHub Pages) the game keeps its records in the browser.

## Deployment

Every push to `main` runs the same checks and the build in GitHub Actions
([.github/workflows/deploy.yml](.github/workflows/deploy.yml)), then deploys to GitHub Pages. If
any check fails, the live site is left as it was.
