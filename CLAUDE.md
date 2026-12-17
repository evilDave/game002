# game002

A top-down rally time trial where every run you have ever driven stays on the ground as tyre marks, and your best line shows apart from the rest.

@~/.claude/skills/game-method/method.md

The method above is how we make all our games. This file adds what is particular to this game, and
wins where the two differ.

## This game

- Design: [docs/design.md](docs/design.md).
- Deployed at https://evildave.github.io/game002/ on every push to `main`.
- Subagents: not for now; one agent working on main while the game is small.
- Platforms: desktop, phones and tablets (iPad) from the start.

## Current work

- **Sharing records** (OpenSpec change `share-records` in `openspec/changes/share-records/`): a
  Cloudflare server keeping the leaderboard, best lines and everyone's tyre marks. Continue from
  the first unticked task in its `tasks.md`. Task 6.2 needs the owner (Cloudflare token and
  GitHub secrets).
