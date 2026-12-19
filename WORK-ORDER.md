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

1. #20 Stop the page zooming on an iPad during a race · agent · a bug that spoils play on tablets. Touches `index.html`, `src/style.css` and the touch controls, as #5 (the foyer, with its own pinch zoom) does: whichever merges second rebases.
2. #25 Maintain the track, so tyre marks never hide the road · decide first · after enough runs the road disappears under the marks. Shared by the server and the game (`shared/markRaster.ts`), maybe with a server schedule; overlaps #2 on the server's tracks and #5's view of the track: whichever merges second rebases.
3. #26 Place gates on straights, and pass a gate with any wheel · decide first · gates on bends are hard and too few let shortcuts through. Rules side (`src/rules/`); the placement rule should be the one #2's generator uses, so it overlaps #2: whichever merges second rebases. Moving gates starts the first stage's records afresh (question 5).
4. #5 Start in a foyer between races · decide first · the biggest change to how the game is met; reworks the start screen, the finish and the camera. Touches `src/game.ts`, `src/hud/`, the camera and `src/input/`.
5. #3 Engine and tyre sounds · decide first · small and self-contained; touches the game side only. Its mute button goes on the start screen, which #5 replaces with the foyer: whichever merges second moves it.
6. #2 Generate stages from a seed · decide first · the largest piece: decisions, then an OpenSpec change, then building. Touches tracks on both the game and the server.

## Decisions waiting on a person

- #4 Decide whether to keep the GitHub Pages copy, and how Cloudflare deploys · owner · a worker puts the two questions to the owner, then does the repo part (workflows and docs).

## Backlog

Not ordered.
