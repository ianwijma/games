# Mine or Die: build specs

One spec per slice. Workers build a slice from its spec without asking the owner (decision 133). The plan and the order are in [../README.md](../README.md). Decisions are cited as "d96" and mean row 96 of [../decisions.md](../decisions.md).

| Spec                                     | Slice                                 | Step | Ends at demo             |
| ---------------------------------------- | ------------------------------------- | ---- | ------------------------ |
| [0-compression.md](0-compression.md)     | Compressed state (core), alongside 1A | 0    | none: measurements table |
| [1a-world.md](1a-world.md)               | World and hands                       | 1    | D1                       |
| [1b-factory.md](1b-factory.md)           | Factory slice                         | 1    | D2, release              |
| [1c-cheats.md](1c-cheats.md)             | Cheats and debug (test tools)         | 1    | images only              |
| [2a-owner-leads.md](2a-owner-leads.md)   | Owner leads                           | 2    | D3                       |
| [2b-save-resume.md](2b-save-resume.md)   | Save and resume                       | 2    | D4                       |
| [2c-stream-scale.md](2c-stream-scale.md) | Streaming, 20 players                 | 2    | D5, release              |
| [3a-full-chain.md](3a-full-chain.md)     | Full chain                            | 3    | D6                       |
| [3b-finish.md](3b-finish.md)             | Finish                                | 3    | D7, release              |
| [4-sound.md](4-sound.md)                 | Sound                                 | 4    | D8, release              |

Step 5 (upgrades, d100, d139) is future and has no spec.

## Rules for every slice

- Repo rules first: `CLAUDE.md`, `games/README.md`, `docs/design.md`. Game code imports only `@games/game`, `@games/react` and `@games/realtime`.
- Rules code is pure and deterministic. The map generator uses its own seeded generator, never `Math.random()`.
- Every number that is tuned by playing lives in `games/mine-or-die/src/tuning.ts` (d108). No magic numbers elsewhere. The demo shows the file's current values.
- Core changes (`packages/*`) follow d113: backward compatible, tested, and recorded by the lead as a decision. `PROTOCOL_VERSION` changes only for an incompatible change.
- A layout marked "per approved mockup" waits for the owner's pick (see the gates in [../README.md](../README.md)). Until then build the behaviour with a plain layout that meets `docs/design.md`; swap the layout in when the pick lands. Do not block on it.
- Smaller screens with no mockup (crafting queue with cancel, refusal messages, menu sheet, price slip, turn and confirm buttons, remove confirm, desktop layout) are laid out by the designer following `docs/design.md` and shown at the slice's demo. There is no wireframe round first (d158).
- "Defaults" sections are choices the lead made because they are cheap to change. Build them as written.
- Each slice is one or more PRs into `develop`. The lead merges after a clean review and green CI (d112). The owner releases (d111); never push a `v*` tag.
- Slices 0C, 2A, 2B and 2C start with a design pass that closes the spec's "Open design findings" and is independently reviewed before coding (see "Slice status" in [../README.md](../README.md)).
- Before a slice is done: `npm test && npm run typecheck && npm run build`, `npm run lint`, `node scripts/check-assets.mjs`, `node scripts/check-versions.mjs`.

## Demos

A demo happens only at the end of a slice that finishes a system (d133). Each spec ends with its demo script. Formats:

| Format         | How                                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Phone images   | 390 x 844 screenshots, WebP, shown side by side when something changed                                                  |
| Short video    | 30 to 60 s screen recording at phone size, only where movement matters                                                  |
| Playable build | The PR's preview deployment (`preview` label, `docs/deployment.md`, "Preview deployments"), opened on the owner's phone |
