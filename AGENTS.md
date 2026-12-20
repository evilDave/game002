# game002

A top-down rally time trial where every run you have ever driven stays on the ground as tyre marks, and your best line shows apart from the rest.

@~/.claude/skills/game-method/method.md

The method above is how we make all our games. This file adds what is particular to this game, and
wins where the two differ.

## This game

- Design: [docs/design.md](docs/design.md). Requirements already built are in `openspec/specs/`.
- Released with shared records at https://game002.davidkclark.workers.dev, by hand from GitHub's
  Actions tab ("Deploy to Cloudflare"), once merged work has been tried on the preview. The
  preview, with records in the browser and the dev menu open, is at
  https://evildave.github.io/game002/, deployed on every push to `main`.
- Platforms: desktop, phones and tablets (iPad) from the start.
- What to work on next is in [WORK-ORDER.md](WORK-ORDER.md), and the work itself is GitHub issues.

## How we work

This repo follows the shared way of working: one GitHub issue per piece of work, a manager session that plans and a worker session per issue, each in its own worktree. The rules are in `~/.claude/skills/feature-worktree/way-of-working.md`, and the `feature-worktree` skill has the procedure. It takes over from the method's "Working in the repo" section.

@~/.claude/skills/feature-worktree/way-of-working.md

### Way of working settings

| Setting         | This repo                                                                                                                                                                                                                                                                                                                                           |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base branch     | `main`                                                                                                                                                                                                                                                                                                                                              |
| Order file      | `WORK-ORDER.md`                                                                                                                                                                                                                                                                                                                                     |
| Checks          | `npm run lint && npm run typecheck && npm run format:check && npm test` (the same as `.githooks/run-checks`)                                                                                                                                                                                                                                        |
| Worktree setup  | automatic: `npm ci` on Node 26 from `.nvmrc`, which also turns on the git hooks                                                                                                                                                                                                                                                                     |
| Run             | `npm start`. Vite takes the first free port from 5173 and the local records server the first free one from 8788, so every checkout can run its own at once; it prints both addresses (`Game: … Records server: …`), and a link to the game by this machine's Tailscale name, for playing on a phone on the tailnet. Give the owner both game links. |
| Hand-over setup | none: each checkout's local records start empty in its own `.wrangler/`, and each port is its own browser origin, so the player key and the records kept in the browser are separate too. Sign in at `/admin/` with `admin` for the foyer's Dev button: the dev menu can clear the records.                                                         |
| Status board    | GitHub only                                                                                                                                                                                                                                                                                                                                         |
| Specs           | OpenSpec (`npx openspec`), in `openspec/changes/`, for work that needs design first                                                                                                                                                                                                                                                                 |
| Domain docs     | `docs/design.md` (the decisions and open questions) and `openspec/specs/`                                                                                                                                                                                                                                                                           |
| Merge           | Rebase and merge                                                                                                                                                                                                                                                                                                                                    |

### Where this way of working and the method meet

- **Pushing.** The manager pushes its own planning commits on `main` (the order file, docs) straight
  away, so every checkout's pull stays a fast-forward. A worker pushes only its own branch, when
  the owner says to ship. Both override the method's "push only when the owner asks".
- **Committing.** A worker leaves its work uncommitted for the owner to try, and commits when the
  owner says to ship: still one commit per idea, so a larger issue may land as several commits.
- **Recording decisions.** A worker records a decision in `docs/design.md` in the same commit as
  its work. When two workers have both added a row to the decisions table, the one rebasing
  renumbers its own row.

## Agent skills

### Issue tracker

GitHub issues on evilDave/game002, through the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels, named as the roles are. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: decisions in `docs/design.md`, requirements in `openspec/specs/`, and a `GLOSSARY.md` once terms are settled. See `docs/agents/domain.md`.
