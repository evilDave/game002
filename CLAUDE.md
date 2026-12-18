# game002

A top-down rally time trial where every run you have ever driven stays on the ground as tyre marks, and your best line shows apart from the rest.

@~/.claude/skills/game-method/method.md

The method above is how we make all our games. This file adds what is particular to this game, and
wins where the two differ.

## This game

- Design: [docs/design.md](docs/design.md).
- Deployed with shared records at https://game002.davidkclark.workers.dev, by hand from GitHub's
  Actions tab ("Deploy to Cloudflare"); and with records in the browser at
  https://evildave.github.io/game002/ on every push to `main`.
- Subagents: not for now; one agent working on main while the game is small.
- Platforms: desktop, phones and tablets (iPad) from the start.

## Current work

- **Sharing records** (OpenSpec change `share-records` in `openspec/changes/share-records/`): built,
  deployed and played on a computer and a phone. All tasks are done; archive the change next.
