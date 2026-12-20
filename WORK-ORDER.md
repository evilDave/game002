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

1. #55 Add a racer tool that finds and drives the fastest line through a stage · agent · agreed with the owner (in the repo under `tools/racer/`, one command per stage, live drives done on request through the agent Chrome); prototyped, with the code on the issue. Touches only `tools/` and `package.json`, so it runs alongside anything; first, so new stages (#51, #2) can get a best time as they arrive.
2. #58 Show which pedals are held on desktop: lights for accelerate, brake and handbrake beside the steering bar · agent · agreed with the owner (beside the steering bar, red brake, green accelerate, amber handbrake, desktop only, always on). Small. Touches the HUD (`src/hud/hud.ts`, `src/style.css`) and `Game.frame`; #52 also adds to the HUD, at the top of the screen, so expect a small rebase in `hud.ts` and `style.css`.
3. #2 Generate stages from a seed · decide first · the largest piece: decisions, then an OpenSpec change, then building. Touches tracks on both the game and the server; places gates the #26 way, and its stages go through #31's stage chooser.
4. #51 Add a third hand-made stage, on snow · decide first · owner chose snow over the whole landscape, short and technical, effects included. Questions on grip, colours, the track crew and spray/sound. Touches surfaces, the track legend and edge rule (as #2 does), ground and marks rendering, particles and tyre sound.
5. #52 Call the bends ahead: pace notes spoken and shown at the top of the screen · decide first · owner agreed spoken and a top-centre arrow diagram, generated from the road, plain words, timed by speed with "into", on every stage with a foyer switch. Questions on bend grades, lead time, voice and the diagram. Touches `src/rules/` (new), the HUD, `src/audio/` and the foyer's panel; best tried on #51's snow stage.
6. #56 Draw the racer's line on each stage as a quiet red racing line · agent · needs #55 · agreed with the owner: always on, the optimiser's driven line, braking stretches marked, beside the record line; the look is settled in play-testing. Touches the ground's line layers (`src/render/markLayer.ts`, `src/config/marks.ts`), the dev menu's lines section, and the stage loading in `src/render/stageView.ts`.
7. #53 Join a duplicate player to their main player on the admin page · agent · agreed with the owner; the worker confirms four smaller answers. Server (`server/`), the admin protocol and page. #2 also touches the server, but its tracks, not players.

## Decisions waiting on a person

None.

## Backlog

Not ordered.
