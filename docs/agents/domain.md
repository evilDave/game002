# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`docs/design.md`**: the decisions table (numbered, each with its reason) and the open questions. Read the decisions that touch the area you're about to work in. This game records decisions here, not in `docs/adr/`.
- **`openspec/specs/`**: the requirements already built, one folder per capability. Read the ones for the area.
- **`GLOSSARY.md`** at the repo root, if it exists.

If `GLOSSARY.md` doesn't exist, **proceed silently**. Don't flag its absence; don't suggest creating it upfront. The `/domain-modeling` skill creates it lazily when terms actually get resolved. A decision, once made, is a new row in the decisions table in `docs/design.md`, in the same commit as the work that follows from it; never an ADR file.

## File structure

Single-context repo:

```
/
├── GLOSSARY.md            ← once terms are settled
├── docs/design.md         ← vision, decisions table, milestones, open questions
├── openspec/specs/        ← requirements already built
├── src/                   ← the game (Babylon.js)
├── shared/                ← code used by the game and the records server
└── server/                ← the records server (Cloudflare Worker)
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`, or as `docs/design.md` uses it where there is no glossary yet. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag decision conflicts

If your output contradicts a decision in `docs/design.md`, surface it explicitly rather than silently overriding:

> _Contradicts decision 19 in `docs/design.md` (handling), but worth reopening because…_
