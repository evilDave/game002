# Work order

The order open GitHub issues should be taken in, and why. How the work itself is done is in `AGENTS.md`, under "How we work".

**This file holds the order and the reasons, and GitHub holds the state.** An issue is taken once it is assigned and carries a claim comment naming its worktree, and from then on the worker owns it until it closes. It becomes available again only if its worker releases it with a comment. Nothing here says what is in flight or done.

**Only the manager edits this file**, and only to plan: it adds new issues where they belong, moves lines when the order changes, and drops lines of closed issues while it is there anyway. Workers leave it alone, so parallel branches never conflict over it. The manager pushes its edits straight away.

## Picking the next work

The manager offers a set of choices, since several workers run at once. A candidate is an issue that:

- is in **Ready for an agent** below, read from the top;
- is open, and not claimed: unassigned, or released by its last worker with a comment;
- has every `needs #n` closed;
- does not edit the same files as an issue already claimed.

The markers on each line:

- **agent**: an agent can do the whole thing.
- **decide first**: the issue sets out options. The worker puts them to the user with a recommendation before it builds anything.
- **human**: a deploy, a console step, a device, a mailbox, or a business, clinical or legal call. Not for an agent.
- **needs #n**: wait until that issue closes.
- **held**: waiting on someone outside the team (named on the line).

## Ready for an agent

The first play-test's issues come first, as the owner asked.

1. #11 Turn the dev menu off on the Cloudflare copy · agent · urgent: anyone on the live copy can change the car's settings and post a record. Ends with a human step: the owner deploys to Cloudflare. #9 then puts the dev menu behind the admin password.
2. #5 Start in a foyer between races · decide first · the biggest change to how the game is met; reworks the start screen, the finish and the camera. Touches `src/game.ts`, `src/hud/`, the camera and `src/input/`.
3. #6 Dim the highlighted lines · agent · small and self-contained: mark colours in config, the HUD's colours, and decisions 10 and 16.
4. #7 Start every run with the steering straight · agent · a bug, small. Touches `src/input/controls.ts` and the start of a run in `src/game.ts`, as #5 does: run it alongside #5 if the owner wants both at once, and whichever merges second rebases.
5. #8 Tune the handling · agent · recovering from off the road, control in a full slide (folded in from #10) and pulling away, tuned with the owner over several rounds. Touches the car's rules and config and the dev menu, nothing else here.
6. #9 Admin page behind a password · decide first · decisions, then an OpenSpec change. Also puts the live dev menu behind the admin password (owner, after #11). Mostly the server; its game-side part (visits, runs, who is online) touches `src/game.ts`, so it rebases after #5. Ends with a human step: the owner sets the password secret and deploys.
7. #1 Run each checkout's records server on its own port · agent · until it is done, two checkouts running the game at once share one records server, so the second checkout's game talks to the first's. That matters most for #9, which changes the server. Small, and touches only `vite.config.ts`, so it can run alongside any of the above.
8. #3 Engine and tyre sounds · decide first · small and self-contained; touches the game side only.
9. #2 Generate stages from a seed · decide first · the largest piece: decisions, then an OpenSpec change, then building. Touches tracks on both the game and the server.

## Decisions waiting on a person

- #4 Decide whether to keep the GitHub Pages copy, and how Cloudflare deploys · owner

## Backlog

Not ordered.
