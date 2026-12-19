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

1. #20 Stop the page zooming on an iPad during a race · agent · a bug that spoils play on tablets. Touches `index.html`, `src/style.css` and the touch controls, as the foyer (#5, merged) does with its own pinch zoom, so it rebases onto the foyer.
2. #25 Maintain the track, so tyre marks never hide the road · decide first · after enough runs the road disappears under the marks. Shared by the server and the game (`shared/markRaster.ts`), maybe with a server schedule; overlaps #2 on the server's tracks: whichever merges second rebases.
3. #26 Place gates on straights, and pass a gate with any wheel · decide first · gates on bends are hard and too few let shortcuts through. Rules side (`src/rules/`); the placement rule should be the one #2's generator uses, so it overlaps #2: whichever merges second rebases. Moving gates starts the first stage's records afresh (question 5).
4. #27 Show split times at each gate · decide first · records the time at each gate and keeps splits with each best. Touches `src/rules/run.ts` as #26 does, and the HUD.
5. #28 Retire or tune mouse steering · decide first · small; the input code and the foyer's controls help.
6. #29 Measure and keep the frame rate smooth on phones and iPads · agent · needs the owner to measure on the devices. A dev-menu readout first; fixes follow the numbers.
7. #30 Throw up dust, gravel and tyre smoke from the wheels · decide first · game side only (`src/render/`), but costs frame rate: tell #29.
8. #31 Add a second hand-made stage, chosen in the foyer · decide first · places its gates the #26 way; its stage chooser must also suit #2's generated stages.
9. #32 Show your recent runs in the foyer · decide first · a read-only player route on the server, and the foyer's panel, as #31 changes.
10. #33 Let the admin remove bests, rename and hide players, and clear tyre marks · decide first · server routes behind the admin session, and the admin page. Server routes overlap #32 and #25.
11. #34 Fill any window with grass, and fence the stage · agent · the owner chose the fix; small questions on the fence. Changes the map's edge in `src/rules/run.ts` (as #26 and #27 do), the ground, and the foyer's limits; #31 and #2 must keep grass round their tracks.
12. #2 Generate stages from a seed · decide first · the largest piece: decisions, then an OpenSpec change, then building. Touches tracks on both the game and the server.

## Decisions waiting on a person

None.

## Backlog

Not ordered.
