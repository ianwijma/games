# Mine or Die: runtime study

Part of [README.md](README.md). Backs decisions 56 to 61 and 67 to 72.

**Decided.** The owner leads (decision 56), built on `@games/realtime` (decision 67).
Only the owner's device runs the factory and it is always the host. Other devices
do not run it. This file holds the study behind those decisions.

| Label    | Meaning                                                               |
| -------- | --------------------------------------------------------------------- |
| CODE     | Read from the source. A `path:line` is given.                         |
| MEASURED | Run on this machine (Node 22, desktop CPU). Script in the scratchpad. |
| ESTIMATE | My judgement or arithmetic. Not run.                                  |

## Verdict

Owner leads on `@games/realtime` (decision 67). No protocol change, no relay change.

- The owner's device runs players and factory in the existing worker. It is the
  only host: every other device joins with `canHost: false`.
- Players walk on the existing channels: controls in, shared snapshot out, own
  move predicted.
- A device gets factory updates only for map chunks near its player (decision 58).
  They ride in the `out` list of the save commit the host already sends 4.3 times
  a second, so they cost no extra relay messages.
- The save travels once, in the lobby, as compressed chunks of up to 200 KB.
- The relay holds nothing of the world.

## What was considered and dropped

| Option                                     | Why dropped                                                             | Decision   |
| ------------------------------------------ | ----------------------------------------------------------------------- | ---------- |
| `@games/game` with a fixed tick            | Whole state in every commit. 20 walkers pass the rate limit.            | 56, 67     |
| `@games/realtime` with the save cap raised | Host uploads the whole world 4.3 times a second. Guest copies go stale. | 56, 67     |
| Every device runs the factory (lockstep)   | Needs drift hashes and strict determinism. Owner leads needs neither.   | 56         |
| A new host takes over from its own copy    | The host never changes.                                                 | 56, 73     |
| Relay checkpoint that holds the world      | The world lives on the owner's device. The relay keeps a tiny head.     | 56, 67     |
| 200 KB budget for the save                 | Saves have no size cap. They travel in chunks.                          | 43, 59     |
| Five-minute save                           | Replaced by a save at day end, on leaving and in the background.        | 46, 55, 69 |
| Turn-based runtime for the factory         | No prediction and a full commit per action. Too slow for walking.       | 67         |

## Owner leads

### 1. What the runtime already does (CODE)

- Host runs `tick` 30 times a second in a worker (`packages/realtime/src/types.ts:13`).
- Guests send held controls 30 a second and actions up to 10 a second
  (`types.ts:29`, `:31`).
- One shared snapshot 15 a second (`types.ts:17`). Own move is predicted
  (`types.ts:268-278`). Others are drawn 100 ms behind (`types.ts:39`).
- Reliable events are batched and applied on guests (`types.ts:146-150`, `:262-267`).
- A commit carries an `out` list, each entry to its own peers, in one relay message
  (`packages/relay-core/src/hub.ts:739-748`).
- Guests join with `canHost: false`, so the relay never elects them
  (`packages/protocol/src/index.ts:82-86`, `packages/relay-core/src/hub.ts:624-628`).
- No background handoff when no peer can host (`packages/realtime/src/session.ts:842-855`).
- `resume` gives the owner its seat back (`packages/relay-core/src/hub.ts:537`, `:546-547`).
- The host stops 15 ticks past the last confirmed save (`types.ts:21-23`,
  `packages/realtime/src/simulation.ts:409-412`).

Limits read from code:

| Limit                       | Value                                       | Source                                                                          |
| --------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------- |
| Relay rate                  | 60 messages a second, burst 120             | `packages/relay-core/src/hub.ts:149`                                            |
| One relay message           | 256 KiB                                     | `packages/protocol/src/index.ts:211`                                            |
| Save cap (open question 36) | 48,000 bytes. Over it: not sent, sim pauses | `packages/realtime/src/types.ts:50`, `packages/realtime/src/session.ts:537-541` |
| Full-game cap               | 48,000 bytes                                | `packages/realtime/src/types.ts:52`                                             |
| Save every                  | 7 ticks, about 4.3 a second                 | `packages/realtime/src/types.ts:19`                                             |
| Empty room expires          | 30 minutes                                  | `packages/relay-core/src/hub.ts:144`                                            |
| Seats                       | 20, fixed at Start                          | `packages/realtime/src/types.ts:41`                                             |

What is new in the core:

| Package      | Size | What                                                                                                  |
| ------------ | ---- | ----------------------------------------------------------------------------------------------------- |
| `protocol`   | none | No new message or field. No `PROTOCOL_VERSION` bump.                                                  |
| `relay-core` | none | No change. Add tests for a room where only one seat can host.                                         |
| `net`        | S    | Expose the socket's queued bytes, so the host can pace save chunks.                                   |
| `game`       | S    | Shared save envelope (game id, version, migrate) and a "start from a save" hook.                      |
| `realtime`   | L    | Pinned host, wait and close timer, seats added mid-round, per-player area payloads, chunked transfer. |
| `react`      | M    | Lobby download bar, waiting screen, join loading screen, remap screen, export and import.             |
| the game     | L    | Factory, chunk diffs, belt animation, inventories on open.                                            |

In `realtime`, the 48 KB save cap (`types.ts:50`, open question 36) and the full-game
cap (`types.ts:52`) need an answer, and `setup` needs a previous state.

### 2. Sync design

**Chunks.** 16 x 16 tiles. A phone watches 3 x 3 chunks around its player, a
desktop 5 x 5. That is one chunk of margin past the screen. (ESTIMATE; tune with
the isometric view, decision 49.)

| Channel                 | Carries                                           | Rate                                 | Kind                  |
| ----------------------- | ------------------------------------------------- | ------------------------------------ | --------------------- |
| Controls (guest up)     | Held input                                        | 30 a second                          | As today              |
| Actions (guest up)      | Build, destroy, pick up, drop, open, close, craft | Up to 10 a second                    | As today              |
| Snapshot (down, all)    | Player positions, money, day clock                | 15 a second                          | Volatile, shared      |
| Events (down, all)      | Build and destroy, whole map (decision 57)        | With snapshots                       | Reliable, shared      |
| Area (down, per player) | Changes in that player's chunks, chunks on entry  | 4.3 a second, inside the save commit | Reliable, per player  |
| Inventory (down, one)   | Contents of an opened inventory                   | On open, then on change, 4 a second  | Reliable, to one peer |

**Machines** send only what changes: a belt run sends item kind, items per minute
and a backed-up flag. A mine sends status and ore left in 10% steps. Smelters and
crafters send status and recipe. The pit sends items per minute. The client draws
the rest (spacing, drill motion, progress bars) from that. A belt run is a straight
line of belt tiles, so one message covers many tiles.

**Belt animation.** The client draws items evenly spaced from the rate and eases to a
new rate over about half a second. A backed-up run is drawn packed and still. What
the client draws is a picture, not the truth. Picking an item off a belt is an
action; the owner's answer says what you really got.

**Inventories.** Opening sends an "open" action. The owner replies to that peer and
keeps sending changes while it is open. It costs one round trip (about 100 to 200 ms),
so show the last known contents. A player's whole own inventory is synced all the
time, in the player's own area payload (decision 70).

**Own movement.** Predicted from unacked controls against the page's world copy,
as in Boxed In. Building shows a ghost at once; the owner's event makes it real.

**Bytes per second per player (ESTIMATE).**

| Flow                         | Small factory (800 belts) | Very large factory (300,000 belts) |
| ---------------------------- | ------------------------- | ---------------------------------- |
| Snapshot, 20 players         | 22 KB/s                   | 22 KB/s                            |
| Area: changes                | 0.2 KB/s                  | 0.5 to 1.5 KB/s                    |
| Area: chunks entered on walk | 0.5 KB/s                  | 2 to 3 KB/s                        |
| Build events, inventory      | 0.1 KB/s                  | 0.3 KB/s                           |
| **Down per player**          | **about 23 KB/s**         | **about 26 KB/s**                  |
| **Owner upload, 20 players** | **about 40 KB/s**         | **about 100 KB/s (0.8 Mbit/s)**    |

The snapshot, not the factory, is the biggest flow (about 1.5 KB for 20 players,
`types.ts:53`). Factory traffic depends on what is near you, not on the factory's size.

Against the relay limit of 60 messages a second (ESTIMATE): the owner sends about
35 (15 snapshots, up to 15 event batches, 4.3 commits, a few replies). A guest sends
about 41 (30 controls, up to 10 actions, pings). One commit with 20 area payloads is
about 20 KB, far under 256 KiB. Separate area messages would cost 86 a second and
break the limit, so they ride in the commit `out`.

### 3. Lobby download and mid-day join

- **Lobby (decisions 59, 71).** The save is gzipped once, base64, and sent in chunks
  of up to 200 KB to a list of everyone. The relay copies per target
  (`packages/relay-core/src/hub.ts:704-718`), so the owner uploads once. Start is
  allowed when every device has it.
- **Mid-day join (decisions 44, 64).** The joiner gets the cached blob of the last
  day-end save plus the build and destroy events since. The owner never stops to
  serialize a big world. Area payloads bring live machine state as the joiner walks.
- **The room locks once play starts (CODE).** The relay locks a real-time room when
  its phase is not the lobby (`packages/relay-core/src/hub.ts:734-738`). A mid-day
  join (decision 44) therefore needs the host to unlock the room with a `room`
  message (`hub.ts:789-796`).
- **Who keeps what (decision 73).** Everyone has the world while playing. Only the
  owner keeps the save.
- The owner paces by queued bytes, so snapshots are not stuck behind the save.

### 4. When the owner is gone

The relay stores a tiny head (round, tick, seats, action records; about 1 to 2 KB,
ESTIMATE) so the host can confirm saves. It never stores the world.

| Event                    | What happens                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------- |
| Owner drops by accident  | No other seat can host. Guests wait with a countdown (decisions 61, 65, 68).        |
| Owner comes back in time | `resume` makes it host again. Its world is still in memory. Loses about 0.5 s.      |
| Owner does not come back | Guests leave. Progress since the last day end is lost (decision 61).                |
| Owner leaves on purpose  | A full save first, then the room closes (decision 55).                              |
| Page reloaded or killed  | Memory is gone: a crash. Loss since the last day end (decision 55).                 |
| Relay restart            | Owner and guests reconnect. The world is on the owner's device, so nothing is lost. |

Silent host (CODE). While the phase is playing, the relay runs a watchdog on the host.
After `WATCHDOG_MS` (3 s) of silence it removes the host from the candidates and elects
another (`hub.ts:667-690`). With the host pinned to the owner, no other seat can host, so
the room has no host until the owner sends a game message again. That message makes the
owner a candidate and host again (`hub.ts:412-417`).

### 5. Practical ceiling

Toy step MEASURED. Real step ESTIMATE: 20 times the toy. Phone ESTIMATE: 5 times
slower than this desktop.

| Belts     | Buildings | Owner on a phone (CPU at 10 steps a second)       | Owner on a desktop | Save JSON   | Gzip   | Lobby wait at 5 Mbit/s |
| --------- | --------- | ------------------------------------------------- | ------------------ | ----------- | ------ | ---------------------- |
| 6,000     | 1,000     | 1 ms, 1%                                          | under 1%           | 94 KB       | 20 KB  | under 0.1 s            |
| 100,000   | 15,000    | 17 ms, 17%                                        | 3%                 | 1.6 MB      | 293 KB | about 0.7 s            |
| 300,000   | 50,000    | 52 ms, 52%                                        | 10%                | 5.2 MB      | 911 KB | about 2 s              |
| 1,000,000 | 150,000   | about 170 ms: the game runs slower than real time | about 35%          | about 17 MB | n/a    | about 7 s              |

What breaks first (ESTIMATE):

1. **Owner's CPU on a phone**, from about 300,000 belt tiles. The game slows for
   everyone (decision 60). A desktop owner goes about 5 times further (decision 72).
2. **Memory.** A save of tens of MB is hundreds of MB as live objects, on the owner
   and on every guest while playing. Phone browsers can kill such a tab.
3. **Lobby wait.** About 20 s at 50 MB (decision 71 shows it).
4. **Day-end save.** Stringify, gzip and IndexedDB of a large save can pause a phone
   for a second or more.

The runtime clones the whole round with JSON on every save
(`packages/realtime/src/simulation.ts:46`, `:474`). With a world of several MB that is
far too slow 4.3 times a second, so the head-only save must not clone the world.
Typed arrays do not survive a JSON clone either. Decide the world's shape in the
first slice. Map size no longer limits much (decision 53): terrain is made from the
seed per chunk.

### 6. Risks

| Risk                                 | What can go wrong                                                      | Check                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Owner's phone goes to the background | The tab is slowed or killed. Everyone pauses. The day can be lost.     | Save when the tab is hidden (decision 69). Desktop hint (decision 72). |
| Owner's connection                   | Everyone's lag depends on one device's network.                        | Not decided: show connection quality in the lobby.                     |
| Owner's upload                       | About 0.8 Mbit/s for 20 players; more if many enter new areas at once. | Spill area payloads into later commits; measure in the first slice.    |
| Picture and truth differ             | Animated belts do not show the real counts.                            | Pick-ups are actions; the owner's answer is the truth.                 |
| Save-resume drift                    | A resumed factory differs from one that never saved.                   | Test: run, save, load, run on; compare with an unbroken run.           |
| Generator change                     | Same seed, different map. Old saves break.                             | The generator is part of the save format (decision 22).                |

## Save size

Terrain comes from the seed. Only changes are stored. Plain JSON, as the relay carries
it (deflate is off and the size limit is set at CODE: `apps/relay/src/server.ts:323-324`;
binary frames are refused at `:398`).

| Thing (MEASURED, synthetic) | Bytes each |
| --------------------------- | ---------- |
| Belt tile                   | about 12   |
| Building                    | about 31   |
| Changed ore tile            | about 12   |
| Chopped or planted tree     | about 6    |
| Player, 40 slots            | about 430  |

| Map (counts ESTIMATE, sizes MEASURED) | Players | Belts  | Buildings | JSON   | Gzip   | Fits one frame? |
| ------------------------------------- | ------- | ------ | --------- | ------ | ------ | --------------- |
| Small 128 x 128                       | 20      | 800    | 120       | 26 KB  | 7 KB   | Yes             |
| Medium 192 x 192                      | 20      | 2,500  | 400       | 67 KB  | 20 KB  | Yes             |
| Large 256 x 256                       | 20      | 6,000  | 1,000     | 153 KB | 43 KB  | Yes             |
| Worst custom 384 x 384                | 40      | 15,000 | 2,500     | 391 KB | 114 KB | **No**          |

- 20 players' inventories are only about 9 KB. They are not the problem.
- Belts are about half of every save. Save size follows what is built, not map size.
- One frame (256 KiB) holds about 10,000 belts plus 1,600 buildings (ESTIMATE). With
  no save cap (decision 43), this only means the save travels in chunks.
- Packing tiles as base64 columns would about halve the size (ESTIMATE).
- JSON round trip of the large save: 1.7 ms here. Parse of 1.6 MB: 11 ms here. A phone
  is maybe 5 times slower (ESTIMATE).

## Measurement

Scripts `size.mjs` and `tick.mjs` are in this session's scratchpad, not in the repo.
They build seeded synthetic saves and time a toy factory step, gzip and parse. Real
factories repeat more, so real gzip will be smaller.
