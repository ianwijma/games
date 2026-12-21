# 1C Cheats and debug (test tools)

Step 1, after 1B. A cheat and debug menu for testing, built as a shared core tool ("test tools")
that any game can plug into. Mine or Die is the first game to register cheats. The slice also
adds the splitter, the combiner, the arm, machine output rules and in/out carets. Decisions: d188
to d201.
Players see the word "Cheats"; the code says "test tools" (`testTools`).

## Goal

A tester on `next dev` or a PR preview can, from the game's menu sheet, give themselves items and
money, bend time and days, move freely, show debug overlays and add bots that wander and mine, so
one person can test the factory, the day loop and multiplayer alone. A release build has none of
the cheat code, and a release host refuses every cheat.

## Before code

- Rebase on `origin/mine-or-die/1b-factory`: 1B is still changing (chest building, prices moved
  into the crafting list, a building options menu, game version 9). Build on what is there.
- Read d188 to d191, `packages/realtime/src/{worker,simulation,session,testing,types}.ts`,
  `packages/game/src/{chat,session}.ts`, `packages/net/src/client.ts` (ping),
  `packages/react/src/types.ts` (module options such as `chatTheme`),
  `games/mine-or-die/src/{game,module,worker,step,day,act,move,limit,sync}.ts`, `client/Hud.tsx`,
  `client/model.ts`, `Board.tsx`.
- Boxed In has its own older dev cheats (`config.dev`, `rules/cheat.ts`). They stay as they are;
  moving them onto test tools is later work.

## Scope

- CORE: the build gate and its check, a separate join version for test builds, host tool calls
  with chat notes and resync, a host tick hook, the shared panel and overlays, a public ping in
  `net`, the test harness option.
- GAME: Mine or Die's first cheats (d190), bots, a state-size overlay and the chunk grid, the
  "Cheats" menu entry (d191).
- GAME: two belt buildings, tier 1: the splitter and the combiner (d192 to d194, see "Splitter
  and combiner"), and the arm (d195, moved here from step 3) with the rule that inventories take
  items only through arms (d196). Normal game content that ships in releases; in this slice
  because the owner asked for them now.

## Out of scope

- Boxed In on test tools. Cheats in release builds in any form. A per-room "cheats off" switch.
- A tampered client that is host can always cheat: the host runs the rules. That is the
  architecture (`docs/architecture.md`), not this slice.
- Bots in day reports and graphs, bots that sell, craft or build.
- Saving cheats or bots across save and resume (2B): saves are per origin, so a preview save never
  reaches the release site.

## Design choices (settled here)

| Question                                | Choice                                                                                                                                                                                                                                                                                                                                                                                                                              | Why                                                                                                                                                                                                                       |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How cheats travel                       | Anything that changes the round is a host tool call: an action `{ type: "@tools", id, args }` through the normal action channel, checked and applied in the simulation like any action. Pure view things (zoom, overlays) stay on the page and send nothing.                                                                                                                                                                      | The host stays the only truth, the result reaches every page the normal way, and the tool code is pure and deterministic like the rules.                                                                                  |
| How the gate reaches the code           | Build gate: `process.env.NEXT_PUBLIC_TEST_TOOLS === "1"`, written out literally at each use site, guards a dynamic `import()` of the tool code (the page option and the worker entry). In a release build the check folds to `false` and the chunk is dropped. `apps/web`'s build runs `scripts/check-test-tools.mjs` after every build, so a release image with cheat code fails to build.                                            | Proven by the check on every build, not assumed.                                                                                                                                                                          |
| How rules know a room may cheat         | Room flag `RoundState.tools: true`, set by the host at Start only when its worker has tool code. A call is applied only when the flag is set and the tools are loaded; a release host has no tool code and refuses `@tools` as an unknown action. A test build also joins with a separate game version (`version + 1,000,000`), so a dev page can never share a room with release pages (the relay already refuses a version mismatch). | The flag can only come from a host commit. The version split closes the case of a `next dev` page pointed at the release relay becoming host. Preview sites already have their own relay (`docs/deployment.md`).          |
| Who may cheat                           | Any player of a tools room. Every accepted call is announced in chat as a note line ("Bo gave themselves 50 iron ore"). At most 4 calls a second per player; more are refused "Slow down".                                                                                                                                                                                                                                       | Testers trust each other; the line tells everyone what changed; the limit stops chat floods.                                                                                                                              |
| Time speed and pause                    | State `rate` (absent = 1, 0 = paused, 2 to 10). In phase "day" the tick's timed part runs `rate` times; movement of players and bots runs once. Repeats stop when the phase leaves "day". Other phases step once. The tick loop stays 30/s.                                                                                                                                                                                         | No core tick change. Prediction replays only own movement, which never speeds up, so it stays exact.                                                                                                                      |
| Bots                                    | A bot lives in game state `bots` (id `bot-1`..`bot-8`), not as a core seat. Its pose, held controls, inventory, work job and brain memory (target, wander direction, next think tick) are all in State. The tool `tick` hook (host only) sets the bot's controls and starts work jobs with a PRNG seeded from round seed, tick and bot id; the game's normal step moves bots and runs their jobs with the same code as seats.        | The runtime has no seat without a connection; a simulated client would need fake sockets in `net` and the relay and tests nothing more. All in State, so a new host continues the same bot paths.                       |
| Fast walk, walk through walls, teleport | Per-player `speed` (2 or 3) and `ghost` in State and in the player's snapshot row. `moveStep` takes them as explicit arguments; `predict` reads them from the snapshot row. Ghost ignores terrain, buildings and other bodies, not the map edge. Turning ghost off on a blocked tile moves the player to the nearest free tile. Teleport sets the pose; the next snapshot carries it.                                             | One movement function for host and prediction, and the inputs come from the same message as the pose, so no rubber-banding.                                                                                               |
| How pages learn a change                | Through the game's events and snapshot, like normal play: inventory events, tile events, money and `rate` in the snapshot, flags in the snapshot row. Only adding or removing bots and jumping to a day ask the core for a resync: one full game to every seat and to the host's own page.                                                                                                                                        | A full game is a restore that resets controls and the camera; keep it for the two calls that change the state's shape.                                                                                                   |
| Refill ore vs world-full                | Refill deletes the taken-ore entries of the 3x3 chunks around the player and drops chunk deltas that become empty. It only shrinks state.                                                                                                                                                                                                                                                                                         | Never trips the world-full limit.                                                                                                                                                                                         |
| Bots vs world-full                      | The world-full bound counts every bot at its widest (pose, controls, full inventory, job, brain). "Add bot" is refused "World is full" when the bound would pass the limit.                                                                                                                                                                                                                                                        | A save over 48 KB is not sent and freezes the room.                                                                                                                                                                       |
| What overlays read                      | FPS: the page's frame loop. Ping: a new public `client.rtt()` in `net` (relay round trip, labelled "Relay ping"). Tick: the latest snapshot. State size: the game's own measure (`limit.ts`) over the page's copy, against `worldLimitBytes`. Chunk grid: drawn by the game's renderer.                                                                                                                                          | Nothing extra goes over the line.                                                                                                                                                                                         |
| What release code still has             | The rules read fields that default to normal play (`rate`, `speed`, `ghost`, `instant`, `free`, `bots`), the realtime refusal branch for `@tools`, the `note` chat flag and `rtt()`. The panel, registry, appliers, bot brain and overlays are only in the lazy chunks.                                                                                                                                                            | Keeps the rules free of `await`, while no cheat can be made in a release.                                                                                                                                                 |

## Core API

### Build gate (`apps/web`, `scripts`)

- `apps/web/next.config.ts`: `env.NEXT_PUBLIC_TEST_TOOLS = "1"` when `NODE_ENV !== "production"` or
  `NEXT_PUBLIC_SITE_VERSION` starts with `pr-`, else `""` (as 7f865b5 did for
  `NEXT_PUBLIC_DEV_GAMES`).
- Each guarded site writes the check literally (no shared constant: a constant across modules may
  not fold) and declares `process` like `games/boxed-in/src/Settings.tsx`.
- `scripts/check-test-tools.mjs <dir> [--absent|--present|--auto]` scans every `.js`, `.css` and
  `.html` under `<dir>` for one marker per lazy chunk: `tt-panel` (panel CSS and markup),
  `Walk through walls` (Mine or Die page tools) and `gave themselves` (Mine or Die host tools in
  the worker chunk). `--absent` fails on any; `--present` fails on any missing; `--auto` picks
  `--present` when `NEXT_PUBLIC_SITE_VERSION` starts with `pr-`, else `--absent`.
- `apps/web` `build`: `next build && node scripts/make-sw.mjs && node ../../scripts/check-test-tools.mjs out --auto`.

### `@games/net`

- `client.rtt(): number | null`: the latest relay ping round trip in ms. Tested.

### `@games/game`

- `ChatMessage` gains optional `note: true`: a host-made line, no budget. `hostNote(about, text)`
  stamps and sends it like `hostSay`. Older pages show it as a normal line (backwards compatible).
- `createSession({ testBuild })`: when true, join and the mismatch check use
  `game.version + TEST_BUILD_VERSION` (1,000,000). Exported constant.

### `@games/realtime`

```ts
/** Host tool code, loaded in the worker. Pure and deterministic like the rules. */
export interface HostTools<State, Event, Scratch = unknown> {
  /** Applies one call; throw GameError to refuse (check everything before the first change). */
  apply(state: State, scratch: Scratch, actor: PlayerId, id: string, args: unknown,
        ctx: ActionContext<Event>): { note: string | null; resync?: true };
  /** Optional: runs before the game's tick, every tick (bots). */
  tick?(state: State, scratch: Scratch, ctx: RealtimeContext<Event>): void;
}
export function defineHostTools<S, E, Sc>(t: HostTools<S, E, Sc>): HostTools<S, E, Sc>;

runRealtimeWorker(game, { tools?: () => Promise<HostTools<...>> });
```

- The worker waits for the loader before it handles `start` or `load` (messages queue), so tool
  code is always there when the round runs.
- `RoundState.tools?: true`: set at `start` when a loader was given; saved and restored with the
  round. A host without tool code that loads a tools round keeps the flag but refuses calls.
- An action with `type: "@tools"` never reaches the game's `parseAction`. It is applied only when
  `round.tools` and tools are present; else refused. Refusals use the normal action verdict.
- Accepted: the simulation posts `{ t: "note", text }` (when not null) to the host page, which
  calls `DriverContext.note(text)` (new) and so `hostNote`. `resync` makes the host send a full
  game to every seat and refresh its own page copy.
- `tick` errors are caught like the game's tick; the tool tick is then off for the run.
- `session.tool(id, args)` on every page sends the call. `createRealtimeTable(game, { tools })` and
  `inProcessSimulation` take the tools directly.

### `@games/react`

```ts
export type ToolParam =
  | { kind: "number"; name: string; label: string; min: number; max: number; value: number; presets?: number[] }
  | { kind: "choice"; name: string; label: string; options: { value: string; label: string; icon?: ReactNode }[] };
export interface PageTool<World> {
  id: string;                          // host tools use the same id
  group: string;                       // a group id from `groups`
  label: string;
  kind?: "button" | "toggle" | "tile"; // tile: the next map tap gives args { x, y }
  params?: ToolParam[];                // a small form; values go into `args`
  page?: true;                         // page only: nothing is sent or announced
  value?(world: World, me: PlayerId): boolean | number | string | null;
}
export interface PageTools<World> {
  groups: { id: string; label: string }[];
  tools: PageTool<World>[];
  overlays?: { id: string; label: string; read(world: World): string }[];
}
export function definePageTools<W>(t: PageTools<W>): PageTools<W>;
```

- Module option `testTools?: () => Promise<PageTools<any>>`, set by a game as
  `process.env.NEXT_PUBLIC_TEST_TOOLS === "1" ? () => import("./tools/page") : undefined`.
- `GameShell` passes `testBuild` to the session and, behind the literal check, lazy-loads the
  panel (`packages/react/src/tools/`, own CSS, class prefix `tt-`) and the game's tools.
- `useTestTools()` returns `null` when off (always in release). When on:
  `{ label: "Cheats", open(), flag(id), tile: { id } | null, tapTile(x, y), cancelTile() }`.
  `flag(id)` is the state of a page-only toggle. The game draws its own extras (chunk grid) from
  `flag`.
- Built-in overlays: FPS, Relay ping, Tick. The game adds its own (State size).
- Adding a cheat = one entry in the game's page list and one `case` in its host `apply`.

## State, actions and events (Mine or Die)

| Where         | Addition                                                                                                                     |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `State`       | `rate?: number`; `bots?: Record<string, BotState>`                                                                           |
| `PlayerState` | `speed?: 2 \| 3`, `ghost?: true`, `instant?: true`, `free?: true`                                                            |
| `BotState`    | pose, `controls`, inventory, work job, `target`, `wander`, `think` (next think tick), name "Bot N", colour after the seats   |
| Snapshot      | `rate` when not 1; each player row gets `f` (bit flags speed/ghost/instant/free) only when set; bot rows after the seats     |
| Version       | bump the game `version` (State and Snapshot change shape)                                                                    |
| Actions       | none new (calls go through `@tools`); events: existing inventory and tile events; money and flags by snapshot                |

## Rules (the first cheats, d190)

Every call checks its args first and refuses with a GameError; the note is the chat line.

| Group | Id         | What it does                                                                                                                                                     | Note                                     |
| ----- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Items | `give`     | item (any `ItemId`, chest included), amount 1 to 999: the normal add-to-inventory code; what does not fit is refused before any change ("Not enough room")         | "Bo gave themselves 50 iron ore"         |
| Items | `money`    | set money to a whole amount (as shown) 0 to 9,999,999                                                                                                            | "Bo set money to 12,000"                 |
| Items | `instant`  | toggle: own crafts finish on the next tick (ingredients still needed)                                                                                            | "Bo turned on instant crafting"          |
| Items | `free`     | toggle: placing does not use the item up (one in hand still needed); every building, chest included                                                              | "Bo turned on free building"             |
| Items | `chest`    | tile kind, only if the chest exists: tap a chest to fill all its stacks with an item, or empty it                                                                 | "Bo filled a chest"                      |
| Time  | `rate`     | 0 (pause), 1, 2, 3, 5, 10: room-wide                                                                                                                             | "Bo set time to x5" / "Bo paused time"   |
| Time  | `dayEnd`   | phase "day": the clock to one tick before the end; the normal day end runs                                                                                       | "Bo skipped to the day end"              |
| Time  | `quota`    | phase "day": earned to at least the quota; money up by the same amount                                                                                           | "Bo met today's quota"                   |
| Time  | `day`      | day 1 to 99, any phase but finished: starts day N with a `startDay(state, n)` split out of `continueDay`. The day in progress keeps no report; a later end of day N replaces a kept report of day N. Resync. | "Bo jumped to day 7"                     |
| World | `teleport` | tile kind: the tile must be on the map and free (any tile with `ghost`)                                                                                         | "Bo teleported"                          |
| World | `speed`    | 1, 2 or 3 times walking speed for yourself                                                                                                                       | "Bo set walk speed x3"                   |
| World | `ghost`    | toggle: walk through terrain, buildings and players; off on a blocked tile moves you to the nearest free tile                                                    | "Bo turned on walk through walls"        |
| World | `zoom`     | page only, toggle: minimum zoom 0.2 instead of 0.5                                                                                                               | none                                     |
| World | `refill`   | refill ore in the 3x3 chunks around you; tile events to every page                                                                                               | "Bo refilled ore nearby"                 |
| Debug | overlays   | page only toggles: FPS, Relay ping, Tick, State size ("23.1 / 40.0 KB"), Chunk grid                                                                              | none                                     |
| Debug | `bots`     | add 1 bot (up to 8, refused when the world would be full) or remove all bots. Resync.                                                                            | "Bo added Bot 3" / "Bo removed the bots" |

- `rate` repeats in phase "day": work jobs, crafts, the factory step (mines, belts, chests), the
  clock, samples and end of minute. Movement of players and bots runs once per tick.
- Bot brain (tool `tick`, phase "day" and `rate` > 0 only): when `tick >= think` (every 60 ticks),
  pick the nearest ore or tree tile with something left within 12 tiles (ties by PRNG). Walk to
  it with stick-like controls (axis steps of 1/8); in reach, start a `work` job with the game's
  own work code. Nothing in reach: walk a PRNG direction until the next think. A full inventory:
  wander only.
- Events about a bot (work-job gains, inventory) are sent like a player's; pages ignore the
  per-player ones keyed by a bot id except to draw the pick-up popup over the bot.
- Bots are never owner, never needed for `continueDay`, never count for `playerGone`, `result`,
  samples or reports. They are drawn like players with their name, in colours after the seats;
  hosts' `bodies` and `predict` both use seats then bots, in snapshot order.

## Splitter and combiner (d192 to d194)

Release content, not a cheat. Built on the belt model as 1B leaves it (items moving at player
carry speed, smooth drawing, chest, the hold options menu). Overrides "No splitters in the first
version" in `recipes.md`.

| Kind       | Size | Inputs (sides, relative to its turn) | Outputs                 | Arrow on top points to |
| ---------- | ---- | ------------------------------------ | ----------------------- | ---------------------- |
| `splitter` | 1x1  | back                                 | left, right (in turn)   | the input side (back)  |
| `combiner` | 1x1  | left, right (in turn)                | front                   | the output (front)     |

- Sides: `front` is `DIRS[rot]` (the building's `rot` is its flow direction, as for a belt),
  `back` the opposite, `left` and `right` exactly as the belt code's left and right feeders
  (`factory.ts`, `(x+dy, y-dx)` and its mirror). The splitter's arrow therefore points to `back`.
- One table in the rules: `KINDS: Record<BuildingKind, { size, blocks, ins: Side[], outs: Side[],
  holds }>`. `size` and `blocks` replace every `kind === "mine"` and "not a belt is 2x2" test
  (`footprint`, `collect`, `isBlocked`, `buildingAt`, `pruneChunk`, `remove`, `BUILDING_ITEMS`,
  `limit.ts`). Tier 2 later is a new row: splitter3 `outs: [left, front, right]`, combiner3
  `ins: [left, back, right]`. No other code names a side.
- Each holds at most one item (`delta.split`, keyed by tile index like `delta.belt`, numeric
  fields: `i` item or absent, `t` ticks since it arrived, `n` turn index) and lets it go after
  the same ticks per item as a belt tile.
- Splitter: takes an item only through its input side. When its item may move it tries
  `outs[n]`; blocked, it tries the other; on a move `n` becomes the port after the one used.
  Both blocked: it keeps the item and takes no new one, so the input belt backs up.
- Combiner: when empty it takes from `ins[n]` if an item is ready there, else from the other
  input; `n` becomes the port after the one used. Both inputs full: the output alternates left,
  right, left, right exactly; one input empty: the other flows at full rate.
- Who may feed an input side: a belt whose front faces it, a mine whose output tile it is (the
  mine pushes from the side opposite its `rot`), an arm, another splitter or combiner output. A
  source facing a side that is not an input holds its item.
- Where an output may go: a belt, entering from the belt's back, left or right (never its front:
  refused, the item waits); the pit; the input side of another splitter or combiner. Not a chest
  or any inventory (d196): blocked.
- They are walkable and do not carry players (belts do). Movement and prediction treat them like
  open ground.

### Factory step order (one owner per transfer)

1B's belts pull: a belt takes from its feeders. Keep that and make every transfer pulled by its
receiver, so an item never moves twice in a tick. Per tick, in this order, each phase in chunk
order then tile index:

1. Mines advance their timers and offer their item.
2. Belts pull (from feeders as today, now also from a splitter or combiner output facing them,
   and from a mine). Within a belt, feeders are tried starting after the one used last
   (round-robin index on the belt tile), so no feeder starves forever.
3. Splitters and combiners pull into their empty slot from their input sides (the combiner by
   `n`).
4. Arms: grab (when idle at the back) and drop (when at the front).

An item moved in a phase is not looked at again in that tick. The same layout across a chunk
border, and after save and restore, gives the same result.
- Crafted by hand, placed, turned (four turns) and removed like a belt. Removing gives the
  building item plus the item inside, all or nothing (the 1B rule: refused "No room" when it does
  not fit). "Grab all items" in the hold menu applies when one holds an item.
- Pictures and events: the same throttled picture event as a belt tile (item inside, moving or
  backed up).
- Art: "Furnace Night" style (`mockups/g1.js`, `w4.js`, `g1-buildings.webp`), drawn like the
  belt, four turns each. A bold arrow on the top, readable at phone zoom 1: splitter toward its
  input, combiner toward its output, plus small side notches on the output sides (splitter) and
  input sides (combiner).
- Cheats: `give` covers both items; `free` covers placing them.

## Arm and inventory intake (d195, d196)

Release content. Moves the arm from step 3 (d98, gate G4) into 1C.

- `arm`: 1x1, sits in the middle of its tile, four turns. It grabs one item at a time from the
  tile behind it and puts it into the tile in front of it.
- The building behind and in front is found with `buildingAt` (so multi-tile buildings work).
- Sources, one generic rule `takeOne(state, tile)`: a belt (its front item, only when it may
  move, as a belt would pass it on), a splitter or combiner (its item, any time), or any building
  with an inventory (chest now: the first non-empty stack; machines later for free). A mine, an
  arm, the pit or open ground is no source: the arm stays idle.
- Targets, one generic rule `putOne(state, tile, item, fromSide)`: any building with an inventory
  that has room (chest now), a belt (entering from the belt's back, left or right; never its
  front), or the input side of a splitter or combiner. The pit, an arm, a mine, open ground or
  anything else takes nothing. Not taken: the arm keeps the item and tries again every tick.
- Cycle: idle at the back; with an item available it grabs, swings to the front
  (`armSwingTicks`), drops when the target takes it, swings back empty (`armSwingTicks`). One
  item per `2 * armSwingTicks` at best. State per arm in `delta.arm`, keyed by tile index like
  belts (host truth), numeric fields: `i` held item or absent, `p` phase (0 back, 1 out,
  2 waiting, 3 in), `t` ticks into the swing. Swings count game ticks, so `rate` speeds them up.
- Pictures: an `arm` picture event (tile, item, phase, the tick the phase began) on every phase
  change, plus the periodic refresh belts get (`PICTURE_REFRESH_TICKS`) so a reloaded guest
  catches up. Pages animate the swing from that tick; at `rate` above 1 the page uses the
  snapshot's `rate` to speed the animation. A chest whose contents an arm changes sends the
  same chest event the hand uses (1B), throttled like belt pictures.
- An arm blocks walking like a mine tile (host and `predict` share the same blocked test).
  Placing one where a player or bot stands is refused ("Someone is standing there"), like a mine.
- World-full bound: every new record (`split`, `arm`) is counted at its widest from placement,
  and a chest at its fullest from placement, so no tick-time change can pass the limit. The
  bound's building record uses the longest kind name.
- Crafted by hand, placed, turned and removed like a belt. Removing gives the arm plus a held
  item, all or nothing ("No room"). "Grab all items" applies while it holds one.
- Direction is clear (d197): the placing ghost draws an arrow to the tile where it will put items
  down. The idle pose faces the grab side. Fully animated: idle facing the source, reach, grab,
  swing to the target, release, swing back.
- Inventories take items only through arms (d196): the chest no longer takes from belts on any
  side. A belt ending on a chest stops like any blocked belt. The same holds for every future
  machine. A belt still runs straight into the pit (the pit is the sale point, not an
  inventory). Splitter and combiner are belt pieces: belts feed them directly.

### Machine outputs and "No valid output" (d198, d199)

- A machine with an output (the mine now, every future machine) outputs only onto a belt piece
  (belt, or a splitter or combiner input side) or straight into a chest standing on its output
  tile. That chest is the one exception to d196. Bare ground, a tree, water, the pit, another
  machine, an arm or the map edge is no valid output. (1B lets a mine drop onto the ground; that
  goes.)
- One derived rule, `outputValid(state, building)`, read the same by host and page from the
  buildings on the map (no new state): a mine or arm whose output tile holds no valid target.
- With no valid output, a building keeps working but passes nothing on: a mine mines and fills
  its own held output up to its normal limit; an arm grabs one item and holds it.
- Label "No valid output" above it. Labels stack: one building can show "Full" and "No valid
  output" at once, one above the other, readable at phone zoom 1. One label stack drawer for
  all buildings; 1B's mine status labels move onto it.

### Input and output carets, see-through ghost (d200, d201)

- Every building with inputs or outputs shows them on the neighbouring tiles: a green caret (an
  open chevron, not a filled shape) on each output tile pointing away from the building, an
  orange caret on each input tile pointing into it. Outlined dark so they read on any terrain at
  phone zoom 1. Shape (in vs out) tells them apart without colour.
- Which: mine (its output tile), arm (input behind, output in front), splitter and combiner (the
  `KINDS` sides), belt (back in, front out), chest (orange in on all four sides, no green: arms
  and machine outputs fill it). Read from the same `KINDS` table and output rules as the host.
- When: on the placing ghost, and on a building while its hold options menu is open. Not on a
  short tap (a tap works the tile).
- The placing ghost of every building (1B ones too) is drawn at about 45% opacity so the ground
  and carets show through; the red tint for a refused spot stays; carets are drawn fully opaque
  on top.
- Art: "Furnace Night", four turns, plus swing frames (back, middle, front), in the art sheet.
- Cheats: `give` and `free` cover the arm.

## Screens and controls

- Menu sheet (top right, `client/Hud.tsx`, as 1B leaves it): a "Cheats" row as the last entry,
  only when `useTestTools()` is not null. Tapping it closes the menu and opens the panel.
- Panel: a core sheet, dark like the game, phone first. Portrait: from the bottom, at most
  `min(60dvh, 520px)`. Landscape: docked right, `min(420px, 50vw)` wide, full height. Safe-area
  insets. A row of group tabs (Items, Time, World, Debug), one group shown at a time; the body
  scrolls inside (`overscroll-behavior: contain`), the page never scrolls. Close button (44 px),
  top right; no animation in.
- Controls: 44 px targets; `user-select: none` and `-webkit-touch-callout: none`. Toggles are
  switches showing `value()`. Numbers: a stepper plus presets (Give: 1, 10, 50, 999). Item choice:
  a grid of item icons with names (the game passes icons). A refused call shows the reason under
  the control for 3 s.
- Tile tools: the panel closes and a banner "Tap the map to teleport" with Cancel shows; the next
  world tap goes to the tool instead of its normal action.
- Overlays: top left under the HUD, small monospace text on a dim plate, `pointer-events: none`.
  Chunk grid: thin lines every 16 tiles, "cx,cy" at each chunk corner, changed chunks tinted.

## Tuning

| Name             | Value                                      |
| ---------------- | ------------------------------------------ |
| rates            | 0, 1, 2, 3, 5, 10                          |
| walk speeds      | 1, 2, 3                                    |
| max bots         | 8                                          |
| bot think        | every 60 ticks (2 s)                       |
| bot reach        | 12 tiles                                   |
| give amount      | 1 to 999                                   |
| jump to day      | 1 to 99                                    |
| min zoom (cheat) | 0.2                                        |
| refill area      | 3x3 chunks                                 |
| calls per second | 4 per player                               |
| join version     | version + 1,000,000                        |
| splitter recipe  | 1 belt, 2 gear, 2 plank, 1 s by hand       |
| combiner recipe  | 1 belt, 2 gear, 2 plank, 1 s by hand       |
| arm recipe       | 2 gear, 2 plank, 1 iron plate, 1 s by hand |
| `armSwingTicks`  | 15 (one item a second at best)             |

The recipes and times go in `recipes.ts` and `tuning.ts` (d108).

## Tests (first)

- realtime: `@tools` refused with no tools; refused with tools but `round.tools` unset (loaded
  from a round without it); applied with both; the note reaches the host page; `resync` sends a
  full game to every seat and the host page; tool `tick` runs only when on and a throw turns it
  off; the worker queues `start` until the loader resolves; same inputs and seed give the same
  state.
- game: `note` lines skip the budget and round-trip through `parseChatMessage`; `testBuild` joins
  with the offset version and refuses a room of the plain version.
- net: `rtt()` is null before the first pong and the round trip after.
- react: a module without `testTools` renders as before; `useTestTools()` is null with the env
  off; the panel renders groups and tools; a page tool sends nothing.
- mine-or-die: each cheat and each refusal; x5 makes the clock and a craft 5 times as fast; pause
  stops crafts while the player walks; ghost walks through a tree and `predict` matches the host;
  ghost off in a tree moves to a free tile; teleport off the map refused; refill lowers the
  measured size; jump to day N; bots: add, cap 8, refused when full, remove, same seed same bot
  paths, a bot mines ore, bots do not block `continueDay`, the bound counts bots.
- gate: `check-test-tools.mjs` unit test on small fixture folders (`node --test`).
- splitter and combiner: 50/50 alternation; one output blocked sends all to the other; both
  blocked backs up the input belt; combiner fairness with both inputs full and full rate with
  one; in and out sides for all four turns of both; a push from a wrong side is refused; item
  count conserved over 2,000 ticks of a loop (none lost or doubled); removal gives building plus
  item, all or nothing; a player walking over one: `predict` matches the host; a mine into a
  splitter's input (works) and into its side (holds); an output facing a belt's front or a chest
  stays blocked; a combiner fed by a mine and by an arm; a belt with two feeders takes turns;
  the same layout across a chunk border and after save and restore gives the same items.
- arm: belt to chest, chest to belt, chest to chest, into a splitter's input; blocked target
  holds and waits; empty source idles; all four turns; removal with a held item (all or nothing);
  item count conserved over 2,000 ticks; a player cannot walk through an arm, `predict` matches;
  a belt into a chest with no arm no longer transfers; a mine still drops onto a belt and a belt
  still sells into the pit; an arm takes from a splitter; an arm facing the pit holds; placing
  an arm on a player or bot is refused; placing at the world-full bound is refused; at `rate` 10
  the arm moves ten times as fast.
- outputs: a mine onto bare ground or into another machine has no valid output and keeps its held
  output; a mine into a chest on its output tile fills the chest; an arm with no valid target
  grabs one and holds it; `outputValid` is false for both and the page shows the label; labels
  stack with "Full".

## Done when

- All tests above pass; `npm test && npm run typecheck && npm run build`, `npm run lint`,
  `node scripts/check-assets.mjs`, `node scripts/check-versions.mjs` pass.
- The default build (no version) passes `--absent`. A build with `NEXT_PUBLIC_SITE_VERSION=pr-1`
  passes `--present`, and served statically with a local relay, its cheats work (give, time x5,
  a bot), which proves the worker chunk loads.
- Every cheat of d190 works on `next dev` alone and with a second page.
- Games that register nothing (Ohno!, Boxed In) are unchanged.
- The relay is unchanged; `PROTOCOL_VERSION` is unchanged (nothing in `packages/protocol` moves).

## Demo script (images, phone 390x844)

1. The menu sheet with the "Cheats" row.
2. The panel on each group: Items, Time, World, Debug.
3. Overlays on: FPS, Relay ping, Tick, State size, chunk grid over the world.
4. Three bots mining near the player.
5. Art sheet: splitter, combiner and arm, four turns each, plus the arm's swing frames, at zoom 1
   (for the owner's art approval, d109).
6. A splitter feeding two belts and a combiner merging them, in the world.
7. An arm moving items from a belt into a chest, and a second arm from the chest onto a belt;
   the arm ghost with its arrow while placing.
8. A mine with "Full" and "No valid output" stacked.
9. Carets: the see-through ghost of an arm, a splitter and a mine while placing, before and after
   the ghost opacity change; a chest's hold menu with its four orange carets.

## Defaults

The worker decides these without asking; each is the recommended default and can be changed by a
later decision.

- Core name "test tools"; players see "Cheats".
- Every room in a dev or preview build is a tools room; there is no switch.
- Any player may cheat; every call is announced; 4 calls a second at most.
- `instant`, `free`, `ghost`, `speed` are per player; `rate` is room-wide.
- Page-only cheats are not announced.
- Bots only walk and mine; they are not in reports.
- "Ping" is the relay round trip; a host round trip is later work.
- Splitter and combiner inputs count as a belt for machine outputs and arms. The pit is no
  target for a mine or an arm (only a belt runs into it).
- Recipes for splitter, combiner and arm as in "Tuning".
