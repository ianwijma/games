# Mine or Die: runtime study

Part of [README.md](README.md). Backs decisions 56 to 61, 67 to 72, 79 to 83 and 87.

**Decided.** The owner leads (decision 56), built on `@games/realtime` (decision 67).
Only the owner's device runs the factory and it is always the host. Other devices
do not run it. The world is streamed, not downloaded (decision 79). This file holds
the study behind those decisions. Text written for the lobby download was replaced
by decision 79.

| Label    | Meaning                                                               |
| -------- | --------------------------------------------------------------------- |
| CODE     | Read from the source. A `path:line` is given.                         |
| MEASURED | Run on this machine (Node 22, desktop CPU). Script in the scratchpad. |
| ESTIMATE | My judgement or arithmetic. Not run.                                  |

## Verdict

Built in slice 2C (2026-12-22): the world is host-only, guests get their area streamed (`docs/realtime-contract.md`, `specs/2c-stream-scale.md`); the 20-player load test is in `docs/limitations.md`.

Owner leads on `@games/realtime` (decision 67). No protocol change is expected. Relay-core and real-time contract changes are allowed when backward compatible and tested (decision 113).

- The owner's device runs players and factory in the existing worker. It is the
  only host: every other device joins with `canHost: false`.
- Players walk on the existing channels: controls in, shared snapshot out, own
  move predicted.
- A device gets factory updates only for map chunks near its player (decision 58).
  They ride in the `out` list of the save commit the host already sends 4.3 times
  a second, so they cost no extra relay messages.
- The world is streamed (decision 79, replaces 59). A guest gets the chunks near it
  and a small overview. Nothing is downloaded in the lobby.
- The relay holds only a small record of the room, never the world (decision 83).

## What was considered and dropped

| Option                                     | Why dropped                                                             | Decision   |
| ------------------------------------------ | ----------------------------------------------------------------------- | ---------- |
| `@games/game` with a fixed tick            | Whole state in every commit. 20 walkers pass the rate limit.            | 56, 67     |
| `@games/realtime` with the save cap raised | Host uploads the whole world 4.3 times a second. Guest copies go stale. | 56, 67     |
| Every device runs the factory (lockstep)   | Needs drift hashes and strict determinism. Owner leads needs neither.   | 56         |
| A new host takes over from its own copy    | The host never changes.                                                 | 56, 73     |
| Relay checkpoint that holds the world      | The world lives on the owner's device. The relay keeps a tiny head.     | 56, 67     |
| 200 KB budget for the save                 | Saves have no size cap. Guests get chunks, not the save (59 replaced).  | 43, 79     |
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

| Limit                  | Value                                       | Source                                                                          |
| ---------------------- | ------------------------------------------- | ------------------------------------------------------------------------------- |
| Relay rate             | 60 messages a second, burst 120             | `packages/relay-core/src/hub.ts:149`                                            |
| One relay message      | 256 KiB                                     | `packages/protocol/src/index.ts:211`                                            |
| Save cap (decision 83) | 48,000 bytes. Over it: not sent, sim pauses | `packages/realtime/src/types.ts:50`, `packages/realtime/src/session.ts:537-541` |
| Full-game cap          | 48,000 bytes                                | `packages/realtime/src/types.ts:52`                                             |
| Save every             | 7 ticks, about 4.3 a second                 | `packages/realtime/src/types.ts:19`                                             |
| Empty room expires     | 30 minutes                                  | `packages/relay-core/src/hub.ts:144`                                            |
| Seats                  | 20, fixed at Start                          | `packages/realtime/src/types.ts:41`                                             |

What is new in the core:

| Package      | Size | What                                                                                                               |
| ------------ | ---- | ------------------------------------------------------------------------------------------------------------------ |
| `protocol`   | none | No new message or field. No `PROTOCOL_VERSION` bump.                                                               |
| `relay-core` | none | Tests for a room where only one seat can host. A small compatible change only if joining mid-round needs it (113). |
| `net`        | S    | Expose the socket's queued bytes, so the host can pace save chunks.                                                |
| `game`       | S    | Shared save envelope (game id, version, migrate) and a "start from a save" hook.                                   |
| `realtime`   | L    | Pinned host, wait and close timer, seats added mid-round, per-player area payloads, chunk streaming (decision 79). |
| `react`      | M    | Waiting screen, join screen, remap screen, export and import. No lobby download bar (decision 79).                 |
| the game     | L    | Factory, chunk diffs, belt animation, inventories on open.                                                         |

In `realtime`, `setup` needs a previous state. The 48 KB save cap (`types.ts:50`)
and the full-game cap (`types.ts:52`) are settled by decision 83, see
[Download or stream](#download-or-stream): never reached, kept as guards.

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

Replaced by decision 79 (streaming, see [Download or stream](#download-or-stream)).
The text below is the old design and is kept as study only. It no longer applies,
and neither does the download progress in decision 71.

- **Lobby (decisions 59, 71, replaced by 79).** The save is gzipped once, base64, and sent in chunks
  of up to 200 KB to a list of everyone. The relay copies per target
  (`packages/relay-core/src/hub.ts:704-718`), so the owner uploads once. Start is
  allowed when every device has it.
- **Mid-day join (decisions 44, 64 replaced by 79).** The joiner gets the cached blob of the last
  day-end save plus the build and destroy events since. The owner never stops to
  serialize a big world. Area payloads bring live machine state as the joiner walks.
- **The room locks once play starts (CODE).** The relay locks a real-time room when
  its phase is not the lobby (`packages/relay-core/src/hub.ts:734-738`). A mid-day
  join (decision 44) therefore needs the host to unlock the room with a `room`
  message (`hub.ts:789-796`).
- **Who keeps what (decisions 73, 75, 79).** Guests hold only nearby chunks and a
  small overview. Only the owner has the whole world and keeps the save.
- The owner paces by queued bytes, so snapshots are not stuck behind the save.

### 4. When the owner is gone

The relay stores a tiny head (round, tick, seats, action records; about 1 to 2 KB,
ESTIMATE) so the host can confirm saves. It never stores the world.

| Event                     | What happens                                                                                                                                                                                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner drops by accident   | Only the creator's seat can host; the relay binds it (2A, "Creator binding"). Guests wait with a countdown to one relay deadline (decisions 61, 65, 68).                                                                                                             |
| Owner comes back in time  | `resume` makes it host again. Its visible page sends `ownerBack` at once and the countdown stops (decision 150). Play goes on at its first commit marked `owner: "ready"` (2A, "Owner ready"). Its world is still in memory. Loses about 0.5 s.                      |
| Owner back, still loading | The room is in Loading (2A): no countdown, no timer closes it, guests see "(Owner) is back, loading the world". A drop, hide or hung page during the load starts a fresh full wait. A load error offers the owner Retry and Leave.                                   |
| Owner does not come back  | The relay closes the room at the deadline (`bye` `room-closed`, `why: "owner-gone"`), seats die, a late `resume` gets `room-not-found`. Progress since the last save is lost (decision 61).                                                                          |
| Owner leaves on purpose   | A full save first, then the relay closes the room for everyone (`why: "owner-left"`, decision 55).                                                                                                                                                                   |
| Page reloaded or killed   | Memory is gone. Back within the wait, the countdown stops when the new page is back as host (decision 150) and the newest save loads into the same room (decision 118). Loss since that save. The restored head, committed with `owner: "ready"`, ends Loading (2B). |
| Relay restart             | With `STATE_FILE` the deadline is in the state file and keeps its time; a room whose owner was present or loading gets a new wait from the restart. Without it (production today) the room is gone: the owner saves and continues in a new room (decision 119).      |

Silent host (CODE today). While the phase is playing, the relay runs a watchdog on the host.
After `WATCHDOG_MS` (3 s) of silence it removes the host from the candidates and elects
another (`hub.ts:667-690`). A pinned owner has no other candidate; its next game message
makes it a candidate and host again (`hub.ts:412-417`), and nothing closes such a room (a voluntary leave removes one seat, an
empty room lives 30 minutes, `hub.ts:562-567`, `:616-619`). Slice 2A adds the opt-in owner
state machine: a watchdog removal starts the one deadline, the watchdog is off while the
deadline runs, and the room closes at the deadline. In Loading the watchdog is on and the
owner's heartbeat commit every 2 s feeds it (2A, "Owner state machine").

### 5. Practical ceiling

Toy step MEASURED. Real step ESTIMATE: 20 times the toy. Phone ESTIMATE: 5 times
slower than this desktop.

| Belts     | Buildings | Owner on a phone (CPU at 10 steps a second)       | Owner on a desktop | Save JSON   | Gzip   | Wait at 5 Mbit/s (old design) |
| --------- | --------- | ------------------------------------------------- | ------------------ | ----------- | ------ | ----------------------------- |
| 6,000     | 1,000     | 1 ms, 1%                                          | under 1%           | 94 KB       | 20 KB  | under 0.1 s                   |
| 100,000   | 15,000    | 17 ms, 17%                                        | 3%                 | 1.6 MB      | 293 KB | about 0.7 s                   |
| 300,000   | 50,000    | 52 ms, 52%                                        | 10%                | 5.2 MB      | 911 KB | about 2 s                     |
| 1,000,000 | 150,000   | about 170 ms: the game runs slower than real time | about 35%          | about 17 MB | n/a    | about 7 s                     |

What breaks first (ESTIMATE):

1. **Owner's CPU on a phone**, from about 300,000 belt tiles. The game slows for
   everyone (decision 60). A desktop owner goes about 5 times further (decision 72).
2. **Memory.** A save of tens of MB is hundreds of MB as live objects on the owner.
   Phone browsers can kill such a tab. Guests no longer hold the whole world
   (decision 79).
3. **Lobby wait.** Gone with decision 79. It was about 20 s at 50 MB.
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

## Download or stream

Decided: design C, streaming plus a small overview (decisions 79 to 83). The owner
asked "download the whole save in the lobby, or stream chunks as needed?". Decision
83 settles the save cap of the real-time runtime.

### The three designs

| Design | What a guest gets                                                                                                         |
| ------ | ------------------------------------------------------------------------------------------------------------------------- |
| A      | The whole save in the lobby (decision 59). Then live changes for nearby chunks (decision 58).                             |
| B      | Only chunks in an interest area around its player and around an open map view. Fetched as it moves. Nothing in the lobby. |
| C      | B, plus a tiny overview of the whole map for the minimap and the zoomed-out view.                                         |

All three stay owner leads (decisions 56, 67). The study assumed a guest makes the
bare terrain itself from the seed (decision 12). Decision 80 changed this: a
streamed chunk carries the terrain as it is now (emptied ore, chopped trees). The
chunk sizes below are therefore estimates from before decision 80.

### Assumptions (ESTIMATE)

| Item                         | Value                                                                                                       |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Chunk                        | 16 x 16 tiles (as in part 2)                                                                                |
| Interest area                | Phone 3 x 3 chunks, desktop 5 x 5, one chunk of margin past the screen                                      |
| Dense chunk, full state      | About 2.5 KB JSON: layout about 2.1 KB (from the per-thing costs under "Save size") plus rates and statuses |
| Dense chunk, live state only | About 0.6 KB: what A sends on entry, since A already has the layout                                         |
| Running speed                | 8 tiles a second, so a new chunk row every 2 s                                                              |
| Overview (C)                 | 4 x 4 cells per chunk, 1 byte each: 16 bytes per chunk                                                      |

### Comparison

| Topic                                 | A: full download                                                                                                    | B: pure streaming                                                                                                                            | C: streaming + overview                                                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Start, 20 players                     | Save size / owner upload. 5 MB save: about 2 s. 50 MB: about 20 s. Waits for the slowest guest (decision 59).       | About 120 KB for the shared area at the pit (decision 30): under 0.5 s                                                                       | Same as B, plus 4 to 16 KB of overview                                                                      |
| Mid-day join                          | Cached day-end blob + events since: 1 to 20 s by save size                                                          | One interest area, 22 to 62 KB: under 0.5 s                                                                                                  | Same as B                                                                                                   |
| Run across a dense factory, per guest | 0.9 to 2.7 KB/s of chunk state                                                                                      | 3.8 to 11 KB/s (full chunks)                                                                                                                 | Same as B                                                                                                   |
| Owner upload, 20 players              | Normal 40 to 100 KB/s. Worst about 80 KB/s.                                                                         | Normal 60 to 120 KB/s. Worst about 250 KB/s (2 Mbit/s): 20 desktops running apart.                                                           | Same as B                                                                                                   |
| Extra relay messages                  | None. Rides the commit `out`.                                                                                       | None. Rides the commit `out`.                                                                                                                | None                                                                                                        |
| 256 KiB frame                         | Lobby blob in chunks of 200 KB                                                                                      | Worst commit about 55 KB. 20 players opening the map at once: about 1.2 MB, spread over about 6 commits (1.4 s)                              | Same as B                                                                                                   |
| Edge of loaded chunks                 | Nothing to load: layout is known                                                                                    | Dark smog (decision 81) until the chunk lands. Rare: the margin gives about 2 s of lead.                                                     | Same as B, and the overview shows what is coming                                                            |
| Minimap, zoomed-out view              | Full detail of the whole map                                                                                        | Only what is loaded. Blank beyond.                                                                                                           | Overview for the whole map: terrain, buildings as dots, players (decision 82). Detail loads where you look. |
| Owner's device work                   | One gzip of the save at load (5 MB: 84 ms MEASURED desktop, about 0.4 s phone ESTIMATE). Serve the blob to joiners. | Cut chunks on entry: about 90 a second worst, a few ms a second. Track 20 interest areas and which chunk versions each guest holds. No gzip. | Same as B, plus keep the overview current on build and destroy                                              |
| Guest memory                          | The whole save as live objects. 5 MB save: about 50 MB. 50 MB save: about 500 MB, can kill a phone tab.             | About 200 cached chunks: a few MB, at any factory size                                                                                       | Same as B, plus the overview                                                                                |
| Lobby screens                         | Loading bar and per-player progress (replaced by 79)                                                                | No download to show                                                                                                                          | No download to show                                                                                         |
| Core work                             | Chunked blob transfer, Start gate, join blob + event replay                                                         | Chunk cutting, interest areas, guest chunk cache                                                                                             | B, plus the overview (S)                                                                                    |

Numbers: blob sizes and gzip time MEASURED on toy data (part 5); every other number
ESTIMATE from the assumptions above.

Notes:

- Interest areas exist in every design (decision 58). B and C send the full chunk
  on entry instead of only its live state. That is the whole extra cost: about
  4 times the chunk traffic while running.
- A guest keeps chunks it has received (decision 80), with a version number. Coming
  back, the owner sends only what changed, or nothing. A far chunk keeps what the
  device last saw and refreshes in range. The farthest chunks are dropped when a
  device holds too many (decision 87).
- The owner caps area payloads per commit (for example 8 KB per player, nearest
  chunks first), so a burst never starves the snapshots.
- B and C remove a whole path: no lobby transfer, no Start gate, no join blob, no
  event replay. Start, join, rejoin and the map view all use the same chunk stream.

### What the relay stores, and the save cap (decision 83)

| Item                        | A                                                                    | B                           | C      |
| --------------------------- | -------------------------------------------------------------------- | --------------------------- | ------ |
| Room, seats, tokens         | Yes                                                                  | Yes                         | Yes    |
| Checkpoint (`commit.state`) | Tiny head: round, tick, seats, action records, rng. About 1 to 2 KB. | Same                        | Same   |
| World, save or chunks       | Never. Blob chunks pass through.                                     | Never. Chunks pass through. | Never. |

Read from code: the relay keeps only `commit.state` as the checkpoint
(`packages/relay-core/src/hub.ts:725`). The `out` entries are forwarded and not kept
(`hub.ts:739-748`).

**Decision 83, the 48,000 byte save cap (`packages/realtime/src/types.ts:50`):**

- The check counts the save state plus the commit envelope with an empty `out`
  (CODE: `packages/realtime/src/session.ts:536`, `packages/game/src/session.ts:723-729`).
- With owner leads the saved state is the tiny head, about 1 to 2 KB. **The cap is
  never reached.** It stays as a guard (decision 83).
- The world must never go into the saved state. That is the "head-only save" core
  change already listed.
- Area payloads will ride in the commit `out`. Today the runtime's save commit sends
  no `out`, so this is new. They are bounded by the 256 KiB frame, not by the
  48 KB cap. The host fills `out` up to about 200 KB and moves the rest to the next
  commit.
- The full-game cap (`types.ts:52`) also stays and is never reached, if a full game
  carries no world: only the head and the player's own inventory (decision 70). In B
  and C the world comes through the chunk stream. In A it comes through the blob.

### Verdict

**Decided (decision 79): C, streaming plus a small overview.**

One-line reason: start and mid-day join take under a second, and guest memory
stays small at any factory size. The cost is more owner upload while players run,
at worst about 2 Mbit/s.

C beats B because a factory game needs a zoomed-out view. Without the overview
the minimap is blank past the loaded area.

### Decisions that changed with C

| Decision | Before                                                       | Now                                                                                                                                                                                                                      |
| -------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 59       | Everyone downloads the save in the lobby before the start    | **Replaced (79).** No lobby download. A guest streams the chunks near it and gets a small overview.                                                                                                                      |
| 64       | Mid-day joiner sees a progress bar while the world downloads | **Replaced (79).** No download, so no progress bar.                                                                                                                                                                      |
| 71       | Lobby shows save size and each player's download progress    | **Download progress voided (79).** Decision 86: the lobby shows the save size to everyone.                                                                                                                               |
| 73       | Guests download the world to play but do not keep it         | **Clarified (75, 79).** Guests hold only nearby chunks and a small overview. Only the owner has the whole world.                                                                                                         |
| 58       | Updates only for chunks near the player                      | **Extended (80, 87).** Also full chunks, with a margin fetched ahead. Received chunks stay and show the last seen state until the device holds too many, then the farthest are dropped. They refresh when back in range. |

The old Verdict bullets in part 3 described A. Decision 79 replaced them.

### Settled

| #   | Type | Question                                                 | Decision                                          |
| --- | ---- | -------------------------------------------------------- | ------------------------------------------------- |
| 1   | CORE | Download (A), stream (B) or stream with an overview (C)? | C (decision 79)                                   |
| 2   | GAME | What does a not-yet-loaded area look like?               | Dark smog (decision 81)                           |
| 3   | GAME | What does the overview show?                             | Terrain, buildings as dots, players (decision 82) |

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
  no save cap (decision 43), this only means a big save cannot go in one message.
- Packing tiles as base64 columns would about halve the size (ESTIMATE).
- JSON round trip of the large save: 1.7 ms here. Parse of 1.6 MB: 11 ms here. A phone
  is maybe 5 times slower (ESTIMATE).

## Measurement

Scripts `size.mjs` and `tick.mjs` are in this session's scratchpad, not in the repo.
They build seeded synthetic saves and time a toy factory step, gzip and parse. Real
factories repeat more, so real gzip will be smaller.
