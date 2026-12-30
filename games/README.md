# Adding a game

A game is a pure rules definition (`game.ts`) plus a React board (`Board.tsx`). The platform
supplies rooms, lobby, ready/start, host migration, reconnects and timers. Read
`docs/architecture.md` first, then `games/tic-tac-toe` (the template).

## Steps

1. Copy `games/tic-tac-toe` to `games/<name>`. In `package.json` rename the package to
   `@games/<name>`; in `src/game.ts` set `id: "<name>"` (`/^[a-z0-9-]+$/`).
2. Write `src/game.ts` first: `defineGame<State, Action, View, Config>({ id, version, minPlayers,
   maxPlayers, defaultConfig, setup, apply, view, ... })`. Optional: `validateConfig`, `isOver`,
   `deadline` + `onDeadline` (turn timers).
3. Write `src/game.test.ts` with `createTable` from `@games/game/testing` (see below). Run
   `npm test -w @games/<name>` until green. Do not start on the UI before this passes.
4. Write `src/Board.tsx` (`"use client"`, props `GameProps<Action, View, Config>` from
   `@games/react`) and, if the game has settings, `src/Settings.tsx`. Options that belong to one
   player's device (a colour-blind aid, say) go in a `Preferences` component instead: the lobby
   shows it to everyone under "On this device", and it stores its own value. Keep such options off
   the board.
   **Feedback** works by itself (`docs/feedback.md`). A game with a canvas calls
   `useFeedbackSource({ picture, state })` in its board, so a report has a picture and says what
   was going on.
   **The whole screen** is for a board with `fullScreen: true` on its module, as a table in 3D
   (`games/blackjack`). Then the shell shows no buttons of its own: the board has a menu with the
   sound, feedback and a way out (`leave`, ask first).
   **A tutorial** points at things with `Pointer` from `@games/react`: an arrow, a bubble with words,
   and the rest gets darker. `games/tin-crooks/src/Lesson.tsx` and `games/fast-poker` are examples.
5. `src/index.ts` exports a `GameModule` (definition, title, description, Board, Settings). Keep the
   `exports["./game"]` entry in `package.json`: it lets logic be imported without React.
6. Register it in the web app, in four places: `apps/web/src/catalog.ts` (slug, title,
   a short description without the number of players, `players` and the `group` it stands in on the
   home page; `shelf.test.ts` compares `players` with the game, so add the game there too),
   `apps/web/src/games.ts` (a dynamic `import()`),
   `apps/web/app/Cover.tsx` (the picture on its box; the type checker fails until it is there) and
   `apps/web/src/icons/<slug>.svg` (its icon on the Home Screen of a phone: 100 by 100, filled to
   the edges, without text; the build fails until it is there). Add
   `@games/<name>` to `apps/web/package.json` dependencies and to `transpilePackages` in
   `apps/web/next.config.ts`, then `npm install`.

A game for one player that needs no room goes another way: no `defineGame`, a place in
`apps/web/src/solo.ts` instead of the catalog, and a page of its own. `games/coin-pusher`,
`games/claw-machine` and `games/no-brakes` are three. When you play it for a long while and it has
something to set, it begins in a lobby of its own (`src/Lobby.tsx` in the first two): `solo-lobby`,
`solo-slips` and `OneOf` from `@games/react` make it look like the others.

## Rules

- State, Action, View and Config are plain JSON (no Map, Set, Date, class instances, undefined).
- `apply(state, action, ctx)` mutates the draft or returns a new state, and must be deterministic:
  use `ctx.random` and `ctx.now`, never `Math.random()` or `Date.now()`. It must not do I/O.
- Reject bad input by throwing `GameError("message")`; the player sees the message. Validate
  everything in an action: it comes from an untrusted client.
- Hide secrets in `view(state, viewer)` (`viewer` is `null` for spectators). Never hide them in the
  UI: every player receives whatever `view` returns.
- Bump `version` whenever the State or Action shape changes (rooms refuse mixed versions).
- Action types starting with `@` are reserved for the runtime (`@ready`, `@start`, ...).
- Face-down cards use `CardBack` from `@games/react`; the site mark is `Logo`. Do not draw your own.
- End a game with `GameOver` from `@games/react`: a paper slip with your headline, optional detail as children, and the owner's "Back to lobby" button.
- Import only `@games/game` and `@games/react`. Never `@games/protocol`, `@games/relay-core`,
  `@games/net` or another game. A real-time game may also import `@games/realtime`.
- `Board` gets `view`, never `state`. `act()` rejects with `GameError` and the shell already shows
  it, so use `act(...).catch(() => {})` unless you need to react.
- Time in the UI comes from `serverNow()`, not `Date.now()`.
- Assets: SVG, WebP, Opus or WOFF2 only, at most 500 KB per file (see `docs/limitations.md`).
- Tailwind classes work in games; the web app scans everything under `games/`.

## The lobby

The shell draws it: invite code, a card per seated player (avatar, name, "you", Host, ready or
away), one card for all open seats, then Settings and the other slips. A game changes it through
the module's optional `lobby`, turn-based and real-time alike:

| `lobby`      | What                                                                                                              |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| `seats`      | How many seats the lobby counts ("5 of 20"), never more than `maxPlayers`. Default: `maxPlayers`.                 |
| `minPlayers` | `(config)`: Start's minimum.                                                                                      |
| `openSeat`   | `(config)`: `{ label, hint? }` for what open seats become (bots), or null.                                        |
| `seatSlot`   | A component at the foot of each seated player's card. Props: `LobbySlotProps<Config>` and `seat`.                 |
| `panelExtra` | A component in the players panel, beside its title (under the cards on a phone). Props: `LobbySlotProps<Config>`. |

`LobbySlotProps`: `config`, `onChange(config)`, `disabled` (true for all but the owner), `seats`
(`LobbySeat`: `id`, `name`, `device`, `isOwner`, `isYou`) and, for a game with `savedLobby`,
`saved` on the owner's page. On the owner's page `config` is what it sent last, also before the
relay has stored it, so build the next change on it. Slots are drawn once the settings are known. A card is narrow (about
100 px on a phone): keep a slot short, its controls at least 44 px high, and open anything longer
in a `<dialog>`. With more than eight seated the list has the class `compact`. Mine or Die's
`client/LobbyCharacters.tsx` is the example.

## Required tests

All through `createTable(game, { players: n })`: `await table.start()`, `await table.act(i, action)`,
`table.view(i)`, `await table.killHost()`, `await table.advance(ms)`, `await table.restart()` (the relay
process dies and comes back from its snapshot). Wrap any other session call
in `table.run(...)`, e.g. `await table.run(table.sessions[0].configure(c))`; a bare `await` on a
session call hangs because nothing is delivered until the table settles.

1. A full round to the end (`sessions[0].getSnapshot().phase === "ended"`, correct winner).
2. Rejected actions: wrong player, illegal move, action after the end (`rejects.toThrow`).
3. Hidden information, if any: other players' views contain none of the secret values.
4. Kill the host after every move (`table.killHost()` then `table.reconnect(oldHost)`) and assert
   the game still finishes with the same result.
5. Deadlines, if any: `table.advance(ms)` fires `onDeadline`.

Packages that simulate whole games run with `--testTimeout=20000` in their `test` script: CI is 5
to 10 times slower than a desktop, so a 0.6 s test can pass Vitest's default of 5 s there. Keep a
single test under about 1 s on a desktop anyway.

## Adding a real-time game

For games where players act continuously (movement, shooting), not in turns. Read the
"Real-time games" section of `docs/architecture.md` first, then `docs/realtime-contract.md`.
The worked example is `games/boxed-in`. Start from `games/tic-tac-toe` for the package files
(`package.json`, `tsconfig.json`), then add `"@games/realtime": "*"` to its dependencies.

### Files

| File            | What                                                                                                                                                                                                                                                                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/game.ts`   | One `defineRealtimeGame` export. Pure rules. Keep `exports["./game"]` in `package.json`.                                                                                                                                                                                                                                                                  |
| `src/worker.ts` | Two lines: `import { game } from "./game"; runRealtimeWorker(game);` (`runRealtimeWorker` is from `@games/realtime`).                                                                                                                                                                                                                                     |
| `src/Board.tsx` | `"use client"`. The canvas board. Props `RealtimeBoardProps<...>` from `@games/realtime`.                                                                                                                                                                                                                                                                 |
| `src/module.ts` | The `RealtimeGameModule` the site mounts: `kind: "realtime"`, `definition`, `title`, `description`, `Board`, `createWorker`, optional `Settings`, `Preferences` and `lobby` (`seats`: how many seats the lobby shows, all when left out; `minPlayers(config)`, `openSeat(config)`: lower Start's minimum and label open seats, e.g. when bots fill them). |
| `src/index.ts`  | Exports the module (and `game`).                                                                                                                                                                                                                                                                                                                          |

`createWorker` must be written exactly like this, in a file next to `worker.ts`, so the
bundler finds the worker:

```ts
createWorker: () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
```

### The definition

`defineRealtimeGame<State, Controls, Action, Config, Snapshot, Event, Scratch>({ ... })`.
`id`, `version`, `minPlayers`, `maxPlayers` (at most 20), `defaultConfig` and `neutralControls`
are plain fields; `validateConfig` is optional. The hooks:

| Hook                       | One line                                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `setup`                    | Builds the round's `State` at Start from `players` (seat order), `config`, `random`, `round`.                                                    |
| `createScratch`            | Builds host-only data (for example position history) from a state, at Start and on a new host. Never saved.                                      |
| `tick`                     | One fixed step (1/30 s). Gets one `TickInput` per seat (controls, shots, connected). Must not throw.                                             |
| `action`                   | One one-off action (pick up, melee). Throw `GameError` to refuse. Check everything before the first change.                                      |
| `playerGone`               | A player left or was kicked: knock them out. Called at most once per player per round.                                                           |
| `playersGone` (optional)   | Same, for all missing seats at once after a host change, so the seat order decides nothing.                                                      |
| `result`                   | `null` while the round runs, else `{ winner, placements }`. Checked after every tick, action and `playerGone`.                                   |
| `snapshot`                 | The shared 15-a-second message: positions, aim, shots since the last one. Aim for 1,500 bytes at 20 players.                                     |
| `applyEvent`               | Guests apply each event the rules emitted (`ctx.emit`) to their copy: inventory, loot, knock-outs. Write one for every event.                    |
| `predict` (optional)       | Own movement: from your pose in the snapshot, replay your unhandled controls against the page's copy of the round. Returns a position or `null`. |
| `spectate` (optional)      | Who a knocked-out viewer may follow, in switching order; `null` while the viewer still plays.                                                    |
| `parseControls` (optional) | Checks untrusted controls from a guest; `null` drops the sample. Default: accept as is.                                                          |
| `parseAction` (optional)   | Checks an untrusted action; throw `GameError` to refuse. Default: needs a string `type`.                                                         |

Opt-ins (all optional; a game without them behaves as always):

- `owner: "fixed"`: the owner's device is always the host and the role never moves. If it drops
  or its page is hidden, everyone freezes and waits with a countdown; then the relay closes the
  room. No hidden-tab handoff.
- `ownerWaitMs(config, game)`: with `owner: "fixed"`, how long to wait for a gone owner, ms
  (default 120,000, 10,000 to 3,600,000). `game` is the round, `null` in the lobby. Pure.
- `lateJoin: true`: needs `owner: "fixed"`. Players may join a running round up to `maxPlayers`.
  A joiner is pending (no game data) until the owner taps "Let in"; the seat is added at a tick
  boundary, departures first.
- `approveJoiners(config, game)`: with `lateJoin`, whether the owner's let-in control has a
  "Refuse" button. Default false.
- `admit(state, { id, name })`: with `lateJoin`, `null` lets the joiner in, a string refuses (the
  joiner stays pending, the owner and the joiner see the text). Pure.
- `playerJoined(state, scratch, { id, name }, ctx)`: with `lateJoin`, the seat was added
  (`ctx.seats` holds it, last); give the player their place. `playerGone` also runs for a
  departed seat, which leaves `ctx.seats` right after; the game's own record of them stays as the
  hook leaves it. A seat's index is its place in `ctx.seats`, so keep no seat indices across
  ticks.
- Module `ownerTheme`: CSS colours for the shell's owner slips, pending screen and let-in banner
  (`--slip-*`). Left out: cream paper. A game also shows the let-in control in its own menu with
  `JoinList` and sets `--join-banner-top` under its HUD.

### Saves (opt-in, fixed-owner games)

A world that outlives its room. Add `saves` to the definition and the owner's device keeps the
world in IndexedDB. The lobby gets a World part: the owner makes a new world there, picks one of
this device or imports a file, and everybody sees which one it is. A world is the same thing as its
save: what it was made with, the players and all they have.
Mine or Die (`games/mine-or-die/src/saves.ts`) is the example. The types are in
`packages/game/src/save.ts`. Every hook is pure and deterministic.

| `saves` hook                  | One line                                                                                                                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `toSave(state)`               | Plain JSON of everything the game keeps outside the runtime's `run` (rng, tick): clocks and every ongoing job.                                                                |
| `fromSave(data, ctx)`         | Builds the state back. Validate every field and throw on a bad shape: an imported file can be edited. `ctx` has `gameVersion`, `generatorVersion`.                            |
| `meta(state)`                 | The Continue list columns (`day`, `money`, `players`). Recomputed on every load, never read from the file.                                                                    |
| `migrate(data, fromVersion)`  | Optional. Brings `data` to `fromVersion + 1`; called for every version from the save's to the build's. A throw means "incompatible".                                          |
| `rejoin(saved, current, ctx)` | Optional. Maps the room's seats onto the saved world and returns `{ state, refused }`. `ctx.mode` is `"recover"` (same-room reload) or `"continue"` (a new room from a save). |
| `checkKept(kept, meta)`       | Optional. Vets the owner page's host store (`keep`) that the save carries. Absent: a save with a non-empty `kept` is refused.                                                 |
| `fits(state)`                 | Optional. The game's own size limit on a loaded state. False: refused as incompatible.                                                                                        |
| `supportsGenerator(version)`  | Optional. False for a `generatorVersion` this build cannot generate; the world is never loaded with other terrain.                                                            |

On the module (`RealtimeGameModule`), all optional:

| Module field       | What                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `Settings`         | What a world is made with. It stands in the World part, and for a saved world it is something to read: use `Facts`.             |
| `RoomSettings`     | What may be another every evening, such as friendly fire. It gets a slip of its own, "This room".                               |
| `WorldMap`         | A small map beside `Settings`, drawn by every page from the config. `disabled` for all but the owner. It may open a map maker.  |
| `savedLobby(data)` | What the lobby shows of a saved world: the `saved` prop of the three above, on the owner's page only. Write it into the config. |
| `generatorVersion` | The version of a seeded generator, put on the saves of a new world.                                                             |

A new world starts with `defaultConfig`, so `Settings` draws a seed when there is none, and never
because it was opened again: the seed that is there belongs to the world. The config of a world
nobody played in is kept with it.

On the board, `useWorldSave()` from `@games/react` is `null` for guests, games without `saves` and
local play. For the owner it has `saveDayEnd({ ended })` (call it when the day-end sequence starts;
`ended: true` when the world is lost; twice in one tick writes once), `exportBackup()`,
`saveAndLeave()`, `newRoomFromLastSave()`, `backToLobby()`, and `saving`, `error`, `fenced`.
`<ExportBackupButton />` shows "Export backup" on iPhone and iPad (`always` shows it everywhere).
The shell does the other saves itself: leave, background, relay drain, link loss, game over.

Bump `version` when a change needs a `migrate` step or changes what a client accepts, and check in
a fixture for every version:

1. Build the save with `createEnvelope` in a `*.fixtures.ts` next to the game
   (`games/mine-or-die/src/saves.fixtures.ts`).
2. Print it with the print test (`PRINT_SAVE=1 npx vitest run src/saves.print.test.ts`; it only
   prints) and put the JSON in `test/saves/<name>.json` with the file tools.
3. The matrix test (`saves.test.ts`, "the checked-in saves load in this build") loads every file in
   `test/saves/` through `migrate` and `fromSave`, and fails when the current `version` has no
   fixture. A later version with no data change needs a fixture, not a `migrate` step.

Also test: a save, load and run on equals a run that never saved; a world over its size limit is
refused; a save from a newer version is refused.

### Rules

- Pure and deterministic: no `Math.random()`, `Date.now()`, timers or I/O. Use `ctx.random`
  and `ctx.tick`.
- Mutate `state` and `scratch` in place. The worker does not copy them.
- Validate before the first change. A `GameError` thrown after a change leaves that change.
- State, Controls, Action, Config, Snapshot and Event are plain JSON.
- Events are things that are not in the snapshot. Controls are what is held now, not a history.
- Bump `version` when State, Controls, Action, Snapshot or Event change shape.
- Sizes: the whole encoded save and the whole full-game message must each stay under 48,000
  bytes. A snapshot should stay near 1,500 bytes at the largest room. Bound everything that
  grows (Boxed In caps bullets at 200 and loot at 400).
- Import `@games/game`, `@games/react` and `@games/realtime` only.

### What the Board gets

`RealtimeBoardProps`: `handle`, `view`, `me`, `players`, `config`, `phase`, `isOwner`,
`backToLobby()`, `leave()`, `serverNow()`.

| Call                           | Use                                                                                                                                                                                                   |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `handle.setControls(c, shot?)` | Whenever input changes. Pass the muzzle `{ x, y, aim }` on firing samples. Send neutral controls on blur and pointer cancel.                                                                          |
| `handle.act(action, shot?)`    | A one-off action. Resolves `{ outcome: "accepted" \| "refused" \| "cancelled", message? }`. Pass `shot` for a melee swing.                                                                            |
| `handle.frame()`               | Call once per animation frame. Gives `latest`, `shown` (draw others from `shown.from` to `shown.to` at `shown.frac`), `predicted` (your token), `events` and `near` (drained), `restored` and `game`. |
| `handle.follow(target)`        | Spectate: a player id or `"next"`.                                                                                                                                                                    |
| `view`                         | Low rate: round, your seat, result, `overlay`, `inputEnabled`, `spectate`. Use it for HUD and overlays, never per frame.                                                                              |

When `frame.restored` is true, clear every effect, smoothing and animation. Never put frames
in React state. The shell mounts the board with its own handle and ends it on unmount; do not
create a session yourself. Sound: read `useSound()` from `@games/react`; play nothing while it
is off (it is on by default; a stored choice wins). The shell shows the toggle in the lobby.

### Tests

Two levels:

1. **The pure rules**, by calling the definition directly (`game.setup`, `game.tick`,
   `game.action`, `game.result`). `games/boxed-in/src/testing.ts` is a small rig for this. Write
   expected numbers by hand.
2. **The whole runtime**, with `createRealtimeTable(game, { players: n })` from
   `@games/realtime/testing`: simulated players on one fake clock. `await table.start()`,
   `table.setControls(i, controls)`, `await table.act(i, action)`, `await table.ticks(n)`,
   `table.game(i)` (a player's copy), `table.hostGame()`, `table.savedGame()`,
   `await table.killHost()`, `await table.reload(i)`, `table.freeze(i)`,
   `await table.restart()`, `await table.backToLobby()`.

Required tests for a real-time game:

1. A full round to the end through the table: right winner, `phase` "ended".
2. Kill the host during play (`killHost`): everyone ends on the same game, at most 0.5 s
   (15 ticks) replayed, and the round still finishes. **A game with `owner: "fixed"` has a
   pinned-owner variant instead** (the host never moves, so there is no host to kill): the owner
   drops (`disconnect(0)`), the guests freeze and no other host is elected; the owner returns
   (`reconnect(0)`) and the same game goes on, at most 0.5 s replayed. The owner hidden
   (`setVisible(0, false)`) pauses the world and visible again resumes it. Mine or Die's
   `runtime.test.ts` is the example.
3. Reload a guest and reload the host (`reload`): same seat, same game.
4. Refused actions: knocked-out actor, item not held, action after the end.
5. Every event has an `applyEvent`: applying a round's batches to its Start copy equals the host.

### Register it in the web app

Same four places as a turn-based game: `apps/web/src/catalog.ts`, `apps/web/src/games.ts`
(`() => import("@games/<name>").then((m) => m.<module>)`), `apps/web/app/Cover.tsx` and
`apps/web/src/icons/<slug>.svg`. Then:

- Add `@games/<name>` to `apps/web/package.json` and run `npm install`.
- Add `@games/<name>` and `@games/realtime` to `transpilePackages` in
  `apps/web/next.config.ts`. This is what lets Turbopack bundle the worker: it bundles
  `new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })` from the
  transpiled package, in dev and in the static export.
- The catalog entry is what lets production's relay accept the game: the next stable release
  sets `ALLOWED_GAMES` from the catalog. The slug must be the game's `id`
  (`node scripts/game-ids.mjs` checks it, in `npm run check`). Add the entry last, and only as
  `docs/deployment.md` says ("Enabling Boxed In").
