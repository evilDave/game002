# game002

A top-down rally time trial where every run you have ever driven stays on the ground as tyre marks, and your best line shows apart from the rest. Built with [Vite](https://vite.dev), TypeScript and
[Babylon.js](https://www.babylonjs.com).

Play it at https://pointful-dave.github.io/game002/.

## Getting started

Requires Node.js 26 (see [.nvmrc](.nvmrc); `nvm use` picks it up).

```sh
npm install
npm start
```

## Scripts

| Script                      | What it does                                                   |
| --------------------------- | -------------------------------------------------------------- |
| `npm start` / `npm run dev` | Start the game locally                                         |
| `npm test`                  | Run the unit tests (`npm run test:watch` to keep them running) |
| `npm run build`             | Type-check and build to `dist/`                                |
| `npm run preview`           | Serve the production build locally                             |
| `npm run typecheck`         | Run the TypeScript compiler, no output                         |
| `npm run lint`              | Lint with ESLint (`lint:fix` to auto-fix)                      |
| `npm run format`            | Format everything with Prettier                                |
| `npm run format:check`      | Check formatting without writing                               |

`npm install` turns on the git hooks in `.githooks/`, which run lint, typecheck, the format check
and the tests before every commit and push.

## Deployment

Every push to `main` runs the same checks and the build in GitHub Actions
([.github/workflows/deploy.yml](.github/workflows/deploy.yml)), then deploys to GitHub Pages. If
any check fails, the live site is left as it was.
