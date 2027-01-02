# Working in this repo

Monorepo for the games on games.wijma.cloud and the shared libraries that make a
multiplayer game quick to build. npm workspaces, Turborepo, TypeScript.

## Read before you change anything

- `docs/architecture.md`: how rooms, the host and the relay work, and why.
- `games/README.md`: how to add a game. Most tasks here are this.
- `docs/design.md`: how every screen should look and behave on a phone. Read
  it before writing any UI.
- `docs/releasing.md`: how a version is released and deployed. Never start a
  release or push a `v*` tag yourself.
- `docs/feedback.md`: the feedback button, its server, and how to handle a
  report. Never copy anything of a player into this repository: it is public.
- `docs/testing.md`: how the tests run on CI and how they stay under 10 minutes.
  Read it before you add a machine there, or a test to Crime or Die.
- `games/crime-or-die/AGENTS.md`: the folders, directions, words and traps of
  Crime or Die. Read it before you change that game.
- `docs/limitations.md`: asset budget, known limits, what is not built yet.
- `docs/game-catalog.md`: the games the core is designed for. Add a row there
  before adding a core feature.

## Layout

| Path                   | What                                           | Depends on           |
| ---------------------- | ---------------------------------------------- | -------------------- |
| `packages/protocol`    | Wire types, limits, validation                 | nothing              |
| `packages/relay-core`  | Rooms, host election, checkpoints. Pure logic. | protocol             |
| `packages/net`         | Client connection, reconnect, transports       | protocol, relay-core |
| `packages/game`        | `defineGame`, turn-based runtime, test harness | net                  |
| `packages/realtime`    | `defineRealtimeGame`, tick loop, snapshots     | game, net            |
| `packages/feedback`    | What a feedback report is, and its limits      | nothing              |
| `packages/react`       | `GameShell` (entry, lobby), hooks              | realtime, feedback   |
| `packages/stage`       | Draws a machine in the light, and its sound    | nothing              |
| `packages/chip-pusher` | A coin pusher: physics (Rust), drawing, sound  | stage                |
| `packages/claw`        | A claw machine: physics (Rust), toys, sound    | stage                |
| `packages/cards`       | Card games: rules, movement, drawing, sound    | stage                |
| `packages/wheels`      | Things that turn: ball, drums, drawing, sound  | stage, cards         |
| `packages/road`        | A road with traffic: rules, drawing, sound     | stage                |
| `packages/bonk`        | A hammer game: rules, movement, drawing, sound | stage                |
| `packages/race`        | A race of tin toys: chances, drawing, sound    | stage                |
| `packages/tumble`      | Loose things: physics (Rust), dice, tin cans   | stage, cards, wheels |
| `games/*`              | One package per game                           | game, react          |
| `apps/relay`           | Node WebSocket server around relay-core        | relay-core           |
| `apps/feedback`        | Makes GitHub issues of feedback from players   | feedback             |
| `apps/web`             | The site. Next.js static export.               | react, games         |

Imports go down this table only. A game imports `@games/game` and
`@games/react`, nothing else from the workspace, and never another game. A
real-time game may also import `@games/realtime`, a game that draws a machine or a table
in 3D `@games/stage`, a game with a coin pusher in it `@games/chip-pusher`, one with a
claw machine `@games/claw`, one with playing cards `@games/cards`, one with a wheel or
drums `@games/wheels`, one with a road full of traffic `@games/road`, one with heads
under a hammer `@games/bonk`, one with a race of tin toys `@games/race`, and one with
dice or other things that tumble `@games/tumble`.

## Commands

```sh
npm install
npm run dev                              # relay on :6767 and the site on :3000
npm test -w @games/<name>      # one package (preferred while working)
npm run typecheck -w @games/<name>
npm run lint                             # biome; `npm run format` fixes
npm run loadtest -w @games/relay   # relay capacity; see docs/deployment.md
npm run ramp -w @games/relay       # add rooms until the relay fails
npm test && npm run typecheck && npm run build   # everything; slow, run once before finishing
```

## Rules

- Packages are consumed as TypeScript source (`exports` point at `src/`). Do not
  add build steps to packages. Use extensionless relative imports and
  `import type` for types.
- Dependencies: every package that uses a dependency must name the same exact
  version of it. `node scripts/check-versions.mjs` enforces it in CI. Declare
  what you import; npm lets undeclared imports work by accident. `protocol`, `relay-core`,
  `net` and `game` take no runtime dependencies.
- Game rules are pure and deterministic. No `Math.random()`, `Date.now()`,
  timers or I/O in `setup`, `apply`, `view` or `onDeadline`.
- Changing `packages/protocol` changes the contract between a deployed relay and
  cached clients. Bump `PROTOCOL_VERSION` for anything not backwards compatible.
- Every behaviour change in `relay-core`, `net` or `game` needs a test. Host
  migration bugs are subtle: reproduce with `createTable` first, then fix.
- Next.js 16 and Tailwind 4 differ from older versions. Check the installed
  package's docs instead of relying on memory.
- Binary assets: SVG, WebP, Opus, WOFF2 only, 500 KB per file, 20 MB per game.
  `node scripts/check-assets.mjs` enforces it in CI. One exception: the compiled engines of
  `packages/chip-pusher`, `packages/claw` and `packages/tumble`. CI builds them again from their
  source and compares; after a change in `engine/`, run `engine/build.sh` and commit the file.
- Do not recreate an existing commercial game's name, artwork or exact content.
  Games in the same genre with their own identity are fine.

## Tidy as you go

- Big files are fine. You may still look at one for cleanup or a refactor.
- Not everything has to be refactored. Refactor only when the points in this
  section hold. Otherwise leave the code as it is.
- Change the files your task needs. Tidy only those, in their own commit.
- You may suggest more: a file to cut, a nearby mess. Write it in the PR text or
  tell your parent thread. The parent or the owner decides.
- A massive change (more than 3 files, or code moved between folders): ask your
  parent thread or the owner first.
- Before a refactor, look at its cost: read the file and what imports it. Tokens
  count. Say so in the PR when it is more than a few files.
- No import or local name that its file never uses: `npm run typecheck` is red
  for one. Take it out. It does not see a parameter, or an export that nobody
  imports.
- A test file of Crime or Die over a minute in `test-times.json` is cut, or
  `docs/testing.md` says why it stays. `npm run check` is red without.

### For refactors only

- Behaviour must not change. If the code has no test, add one first. Show the
  same result: tests, and a check of the output where one exists. Crime or Die
  has two, the lock and the pictures in `docs/testing.md`. A difference is only
  red on a branch with `refactor` in its name, so name yours like that.
- A move or rename is merged alone. Then develop is green before the next move.
- Merge conflicts and CI time are real costs here. A hub (a file many others
  import) reaches most tests, so change it only when the task needs it. While
  somebody cuts one, only they edit it.
- Keep imports one way. Crime or Die has a guard for that, in `npm run check`:
  `node scripts/check-structure.mjs`.
- How code of Crime or Die moves into the folder of its feature:
  `docs/crime-or-die/refactor/moving-a-feature.md`.
- Format only the files you changed, as a commit of its own.
