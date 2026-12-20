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

1. #43 Sign in as admin at /admin on every copy, with Dev and Admin buttons in the foyer · agent · small questions (Pages password, the secrets files). Admin sign-in doesn't stick today, likely the `Secure` cookie over plain http. Touches the admin page and server, and the foyer's panel (as #31 does). Ends with human steps: fill the password files, push the secrets, deploy.
2. #38 Make the gate posts yellow plastic bollards that fly out of the way when hit · agent · split out of #25 with the owner's answers; small questions on colours. The gates' look (`src/render/gatesView.ts`) and a little of the run rules.
3. #44 Let the engine over-rev a little when pulling away · agent · sound only, tuned by ear. Touches `src/audio/` and its config, nothing else in flight.
4. #28 Retire or tune mouse steering · decide first · small; the input code and the foyer's controls help.
5. #30 Throw up dust, gravel and tyre smoke from the wheels · decide first · game side only (`src/render/`), but costs frame rate: tell #29.
6. #31 Add a second hand-made stage, chosen in the foyer · decide first · places its gates the #26 way; its stage chooser must also suit #2's generated stages.
7. #2 Generate stages from a seed · decide first · the largest piece: decisions, then an OpenSpec change, then building. Touches tracks on both the game and the server.

## Decisions waiting on a person

None.

## Backlog

Not ordered.
