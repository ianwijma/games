# Mine or Die: runtime study

Part of [README.md](README.md). Backs decisions 56 to 61 and 67. Its older sections are superseded.

**This is a recommendation, not a decision.** Nothing here is confirmed until the
owner says yes.

**Revised after decisions 49 to 61.** The owner replaced the sync model: **owner
leads** (56). Only the owner's device runs the factory and it is always the host.
Other devices do not run the factory. The current design is in
[Owner leads](#owner-leads-open-question-28). Sections that assume "every device
runs the factory" (lockstep, drift hashes, a new host taking over) are kept short,
for the record, and marked **Superseded**.

Labels used below:

| Label    | Meaning                                                               |
| -------- | --------------------------------------------------------------------- |
| CODE     | Read from the source. A `path:line` is given.                         |
| MEASURED | Run on this machine (Node 22, desktop CPU). Script in the scratchpad. |
| ESTIMATE | My judgement or arithmetic. Not run.                                  |

## Verdict

**Build owner leads on `@games/realtime`.** It fits the runtime as it is today,
with no protocol change and no relay change.

- The owner's device runs players and factory in the existing worker. It is the
  only host: every other device joins with `canHost: false`, so the relay never
  elects anyone else.
- Players walk on the existing channels: controls in, shared snapshot out, own
  move predicted.
- Each device gets factory updates only for the map chunks near its player. They
  ride in the `out` list of the save commit the host already sends 4.3 times a
  second, so they cost no extra relay messages.
- The save travels once, in the lobby, as compressed chunks of up to 200 KB.
- The relay holds nothing of the world.

One-line reason: the runtime already has a host-only simulation, per-peer
payloads in one commit, and a "host may opt out" flag. Owner leads needs new game
code and one L-size runtime change, not a new sync engine.

Option A (`@games/game` with a fixed tick) does not work. It sends the whole
state on every action, and 20 walking players pass the relay's rate limit at
once.

## Owner leads (open question 28)

Recommendation, not a decision. Follows decisions 53 to 61.

### 1. How it maps onto `@games/realtime`

Reused as it is (CODE):

| Part                | What it does today                                                              | Source                                                                                |
| ------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Worker simulation   | Host runs `tick` 30 times a second in a worker                                  | `packages/realtime/src/types.ts:13`, `:226-231`                                       |
| Control stream      | Guests send held controls 30 a second                                           | `packages/realtime/src/types.ts:31`                                                   |
| Actions             | One-off commands, up to 10 a second, with a verdict                             | `packages/realtime/src/types.ts:29`, `:232-239`                                       |
| Shared snapshot     | 15 a second, one message to a list of ids                                       | `packages/realtime/src/types.ts:17`, `packages/realtime/src/session.ts:389-390`       |
| Own-move prediction | `predict` replays unacked controls against the page's world copy                | `packages/realtime/src/types.ts:268-278`                                              |
| Others drawn behind | 100 ms interpolation delay                                                      | `packages/realtime/src/types.ts:39`                                                   |
| Reliable events     | Batched, applied on guests with `applyEvent`                                    | `packages/realtime/src/types.ts:146-150`, `:262-267`                                  |
| Per-peer payloads   | A commit carries an `out` list, each entry to its own peers. One relay message. | `packages/relay-core/src/hub.ts:739-748`, `:444-452`                                  |
| Pause on lost relay | Host stops 15 ticks past the last confirmed save                                | `packages/realtime/src/types.ts:21-23`, `packages/realtime/src/simulation.ts:409-412` |

Already possible without a core change (CODE):

| Need                     | How                                                                                                            | Source                                                                           |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Host pinned to the owner | Guests join with `canHost: false`. The relay only elects `canHost` seats.                                      | `packages/protocol/src/index.ts:82-86`, `packages/relay-core/src/hub.ts:624-628` |
| No background handoff    | The runtime hands off only to `canHost` peers, so with none it stays.                                          | `packages/realtime/src/session.ts:842-855`                                       |
| Owner back after a drop  | `resume` gives the seat back and runs an election. A host the watchdog removed comes back on its next message. | `packages/relay-core/src/hub.ts:537`, `:546-547`, `:412-417`                     |
| Room open while playing  | The host sends `room { locked: false }`. The relay only re-locks on a phase change.                            | `packages/relay-core/src/hub.ts:789-796`, `:734-738`                             |

New in the core:

| Package      | Size | What                                                                                                                                                                                                                                                                                                                                   |
| ------------ | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `protocol`   | none | No new message or field.                                                                                                                                                                                                                                                                                                               |
| `relay-core` | none | No change. Add tests for a room where only one seat can host: drop, watchdog, resume.                                                                                                                                                                                                                                                  |
| `net`        | S    | Expose the socket's queued bytes, so the host can pace the save chunks.                                                                                                                                                                                                                                                                |
| `game`       | S    | Shared save envelope (game id, version, migrate) and a "start from a save" hook.                                                                                                                                                                                                                                                       |
| `realtime`   | L    | Owner-leads mode: pinned host, "waiting for owner" pause and close timer. Seats added mid-round. Per-player interest payloads in the commit `out`. Reliable chunked transfer with Start gated on "everyone has it". Head-only save. Drop the 48 KB full-game cap (`packages/realtime/src/types.ts:52`). `setup` gets a previous state. |
| `react`      | M    | Lobby download bar, "waiting for owner" screen, join loading screen, remap screen, export and import.                                                                                                                                                                                                                                  |
| the game     | L    | Factory, chunk diffs, belt animation, inventories on open.                                                                                                                                                                                                                                                                             |

`PROTOCOL_VERSION`: **no bump** (CODE: nothing above changes a message shape or
the 256 KiB frame, `packages/protocol/src/index.ts:12`, `:211`).

### 2. Sync design

**Chunks.** 16 x 16 tiles. A phone watches 3 x 3 chunks around its player (48 x 48
tiles), a desktop 5 x 5. That is one chunk of margin past the screen, so a chunk
is loaded before it comes into view. (ESTIMATE; tune with the isometric view,
decision 49.)

**Channels.**

| Channel                 | Carries                                                         | Rate                                        | Kind                  |
| ----------------------- | --------------------------------------------------------------- | ------------------------------------------- | --------------------- |
| Controls (guest up)     | Held input                                                      | 30 a second                                 | As today              |
| Actions (guest up)      | Build, destroy, pick up, drop, open, close, craft               | Up to 10 a second                           | As today              |
| Snapshot (down, all)    | All player positions, money, day clock                          | 15 a second                                 | Volatile, shared      |
| Events (down, all)      | Build and destroy, for the whole map (decision 57)              | With snapshots                              | Reliable, shared      |
| Area (down, per player) | Changes in that player's chunks; full state of a chunk on entry | 4.3 a second, inside the save commit        | Reliable, per player  |
| Inventory (down, one)   | Contents of an opened inventory                                 | On open, then on change, at most 4 a second | Reliable, to one peer |

**What each machine sends** (only when it changes; the owner keeps the real counts, decision 57):

| Machine  | Fields                                                       | Client animates               |
| -------- | ------------------------------------------------------------ | ----------------------------- |
| Belt run | Item kind, items per minute (rounded to 5%), backed-up flag  | Item spacing and movement     |
| Mine     | Status (working, blocked, out of ore), ore left in 10% steps | Drill motion                  |
| Smelter  | Status, recipe, fuel-low flag                                | Progress bar from recipe time |
| Crafter  | Status, recipe                                               | Progress bar from recipe time |
| Pit      | Items per minute taken; money goes in the snapshot           | Items dropping in             |

A belt run is a straight line of belt tiles between two turns or joins. Sending
per run, not per tile, keeps the message small.

**Belt animation.** The client draws items evenly spaced: spacing = belt speed /
items per minute. Items move at belt speed and vanish at the end of the run. A
backed-up run is drawn packed and still. When a new rate arrives, the client eases
to it over about half a second instead of jumping. What the client draws is a
picture, not the truth. Picking an item off a belt is an action; the owner's
answer says what you really got.

**Inventories.** Opening sends an "open" action. The owner replies with the
contents to that peer and keeps sending changes while it is open. "Close", or a
disconnect, stops it. Opening costs one round trip (about 100 to 200 ms), so show
the last known contents or a short spinner. Own hotbar counts are needed all the
time; I propose they ride in the player's own area payload (a few bytes). That is
a small exception to decision 57 for the owner to confirm.

**Own movement.** As in Boxed In: predicted from unacked controls with `predict`,
against the page's world copy (terrain from the seed, buildings from the save
plus build events). Others are drawn 100 ms behind. Building shows a ghost at once;
the owner's event makes it real.

**Bytes per second per player (ESTIMATE).**

| Flow                         | Small factory (800 belts) | Very large factory (300,000 belts)               |
| ---------------------------- | ------------------------- | ------------------------------------------------ |
| Snapshot, 20 players         | 22 KB/s                   | 22 KB/s                                          |
| Area: changes                | 0.2 KB/s                  | 0.5 to 1.5 KB/s                                  |
| Area: chunks entered on walk | 0.5 KB/s                  | 2 to 3 KB/s (a chunk is about 1.8 KB when dense) |
| Build events, inventory      | 0.1 KB/s                  | 0.3 KB/s                                         |
| **Down per player**          | **about 23 KB/s**         | **about 26 KB/s**                                |
| **Owner upload, 20 players** | **about 40 KB/s**         | **about 100 KB/s (0.8 Mbit/s)**                  |

Snapshot is about 1.5 KB for 20 players (target at `packages/realtime/src/types.ts:53`).
The snapshot, not the factory, is the biggest flow. Factory traffic depends on how
much is near you and how often it changes, not on the factory's total size.

**Against the relay limits (CODE limits, ESTIMATE use):**

| Limit                                                                  | Owner (host)                                                                                                                              | Guest                                          |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 60 messages a second, burst 120 (`packages/relay-core/src/hub.ts:149`) | About 35: 15 snapshots, up to 15 event batches, 4.3 commits with area payloads, a few inventory replies                                   | About 41: 30 controls, up to 10 actions, pings |
| 256 KiB per message (`packages/protocol/src/index.ts:211`)             | One commit with 20 area payloads is about 20 KB. If many players enter new chunks at once, the host spills the rest into the next commit. | Not reached                                    |

Sending area updates as separate per-player messages would cost 20 messages per
round, so 86 a second at 4.3 Hz, and break the limit. Riding in the commit `out`
avoids that.

### 3. Lobby download and mid-day join

| Step                    | Lobby (decision 59)                                                                                                                               | Mid-day join (decision 44)                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| What                    | The save as loaded, gzipped once, base64, in chunks of up to 200 KB                                                                               | The cached blob of the last day-end save, plus the build and destroy events since |
| To                      | One send to the list of everyone in the lobby. The relay copies per target (`packages/relay-core/src/hub.ts:704-718`), so the owner uploads once. | That joiner, or a list if several join close together                             |
| Then                    | Start is allowed when every device says it has the save                                                                                           | The joiner gets a seat, then area payloads give it live chunk state               |
| Cost to the owner's CPU | One gzip at load                                                                                                                                  | None: the blob is already made at day end                                         |

Sending the cached day-end blob plus events means the owner never pauses to
serialize a big world mid-day. Live machine state is not needed in the blob: the
area payloads bring it as the joiner walks.

**Time for 20 players (ESTIMATE; JSON and gzip sizes MEASURED on toy data, see "Toy measurements").**

| Save JSON | Gzip + base64 | Chunks | Owner upload at 5 Mbit/s | Guest download at 10 Mbit/s |
| --------- | ------------- | ------ | ------------------------ | --------------------------- |
| 150 KB    | about 60 KB   | 1      | under 0.1 s              | under 0.1 s                 |
| 1.6 MB    | about 400 KB  | 2      | about 0.7 s              | about 0.3 s                 |
| 5.2 MB    | about 1.2 MB  | 6      | about 2 s                | about 1 s                   |
| 50 MB     | about 12 MB   | 60     | about 20 s               | about 10 s                  |

Because the relay fans out, 20 players cost the owner the same upload as one.
The relay sends 20 copies; a 12 MB save is 240 MB of relay egress per start.

**Rate limit:** 60 chunks fit in the burst of 120, but the owner paces by queued
bytes anyway, so snapshots and area payloads are not stuck behind the save. In
practice that is a few chunks a second, well under 60.

### 4. What the relay stores and when the owner is gone

| Item                  | Stored?                                                                                |
| --------------------- | -------------------------------------------------------------------------------------- |
| Room, seats, tokens   | Yes, as today                                                                          |
| Checkpoint            | A tiny head: round, tick, seats, action records. About 1 to 2 KB. No world. (ESTIMATE) |
| The save or the world | **No.** Chunks pass through and are not kept.                                          |

The relay still needs a commit to confirm, because the host pauses itself when
saves stop being confirmed (pause rule above). So the head stays.

| Event                             | What happens                                                                                                                                                                                                                           |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner drops by accident           | No other seat can host, so the relay has no host (CODE, `packages/relay-core/src/hub.ts:624-635`). The owner's sim stops 0.5 s later by itself. Guests show "Waiting for the owner" with a countdown (question 29 proposes 2 minutes). |
| Owner comes back in time          | `resume` makes it host again. Its world is still in memory. Play goes on. Loses about 0.5 s.                                                                                                                                           |
| Owner does not come back          | Guests leave when the countdown ends. The empty room expires after 30 min (`packages/relay-core/src/hub.ts:144`). Progress since the last day end is lost (decision 61).                                                               |
| Owner leaves on purpose           | A full save first, then the room closes (decision 55).                                                                                                                                                                                 |
| Owner's page reloads or is killed | Memory is gone, so it counts as a crash: loss since the last day end (decision 55).                                                                                                                                                    |
| Relay restart                     | Owner and guests reconnect. The world is on the owner's device, so nothing is lost.                                                                                                                                                    |

### 5. New practical ceiling

Only the owner's device runs the factory. Guests only draw. (Toy step MEASURED,
real step and phone speed ESTIMATE: real step 20 times the toy, phone 5 times
slower than this desktop.)

| Belts     | Buildings | Owner on a phone: step, CPU at 10 steps a second  | Owner on a desktop | Save JSON   | Lobby wait at 5 Mbit/s |
| --------- | --------- | ------------------------------------------------- | ------------------ | ----------- | ---------------------- |
| 6,000     | 1,000     | 1 ms, 1%                                          | under 1%           | 94 KB       | under 0.1 s            |
| 100,000   | 15,000    | 17 ms, 17%                                        | 3%                 | 1.6 MB      | about 0.7 s            |
| 300,000   | 50,000    | 52 ms, 52%                                        | 10%                | 5.2 MB      | about 2 s              |
| 1,000,000 | 150,000   | about 170 ms: the game runs slower than real time | about 35%          | about 17 MB | about 7 s              |

What breaks first, in order (ESTIMATE):

1. **Owner's CPU on a phone**, from about 300,000 belt tiles. The game slows for
   everyone (decision 60). A desktop owner goes about 5 times further.
2. **Memory.** A save of tens of MB is hundreds of MB as live objects, on the
   owner and on every guest (everyone holds the save, decision 59). Phone
   browsers can kill such a tab. Around 1,000,000 belt tiles.
3. **Lobby wait.** Grows with the save: about 20 s at 50 MB.
4. **Day-end save** on the owner: stringify, gzip and IndexedDB of a large save
   can pause the game a second or more on a phone.

Map size no longer limits much (decision 53): terrain is made from the seed per
chunk, only where a device looks or a building stands.

### 6. Top risks and owner decisions

| Risk                                 | What can go wrong                                                                   | Check                                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Owner's phone goes to the background | Browsers slow or freeze the tab. Everyone pauses. iOS may kill it: the day is lost. | Save when the tab is hidden (owner decision 1). Advise a desktop owner for big games. |
| Owner's connection                   | Everyone's lag and pauses depend on one device's network.                           | Show the owner's connection quality in the lobby.                                     |
| Owner's upload                       | About 0.8 Mbit/s for 20 players; more if many walk into new areas at once.          | Spill area payloads into later commits; measure in the first slice.                   |
| Picture and truth differ             | Animated belts do not show the real counts.                                         | Pick-ups are actions; the owner's answer is the truth.                                |
| Large saves on phones                | Memory and lobby wait grow with no limit (decisions 53, 60).                        | Show save size and expected wait in the lobby.                                        |

Owner decisions: see [Owner decisions needed](#owner-decisions-needed).

## The three options in one table

**Record.** Column C below is the lockstep hybrid of decision 42. **Superseded**
by owner leads (decision 56).

| Topic                       | A: `@games/game` + fixed tick                                          | B: `@games/realtime`, cap raised                                      | C: hybrid on `@games/realtime` (recommended)                                            |
| --------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Who advances time           | Host, via one relay alarm per tick                                     | Host worker, 30 ticks a second                                        | Host for players. Every device steps the factory itself.                                |
| What breaks first           | Host rate limit: every step and every move is a full commit            | Host upload: whole world every 233 ms. Then factory events per tick.  | Desync between devices, if a rule is not deterministic                                  |
| Wire per second, 20 players | Full state + views per commit. Many MB/s. (ESTIMATE)                   | About 650 KB/s host upload for a 150 KB world. (ESTIMATE)             | Small: snapshots, events, a head save of a few KB. Same at any factory size. (ESTIMATE) |
| Movement on a phone         | No prediction. Each step waits a round trip. Hops tile by tile.        | Own move predicted. Others smooth, 100 ms behind.                     | Same as B                                                                               |
| Late joiner, mid-day        | Refused: room locks once play starts                                   | Refused: waits for the next lobby                                     | Refused today. Decision 44 needs it: seats added mid-round, world sent in chunks.       |
| Host migration              | One full commit. Cheap.                                                | Checkpoint + up to 0.5 s replay + one full game to all                | New host uses its own world copy + the small head. Loses up to about 0.5 s.             |
| Core work                   | L: a lockstep mode inside `game`. That is option C in the wrong place. | M                                                                     | M                                                                                       |
| Risk                        | High. Does not scale.                                                  | Medium. Upload and events grow with the factory.                      | Medium. Determinism must be tested hard.                                                |
| Save decisions              | Owner only sees its own view. Host must ship the state to it.          | Owner keeps a copy, but factory parts go stale unless sent as events. | Owner's own copy is exact. It saves from its own device.                                |

## A: `@games/game` with a fixed tick

How it would run, read from the code:

| Step           | What happens                                                                                                           | Source                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Time           | The host sets a relay alarm per deadline. The relay fires it to the host only. A 10 Hz tick moves it 100 ms each time. | `packages/game/src/session.ts:489-497`, `packages/relay-core/src/hub.ts:775-789` |
| A move         | The guest sends an action to the host. The host applies it and commits.                                                | `packages/game/src/session.ts:506-523`                                           |
| A commit       | One commit per action. It holds the **whole state** as checkpoint plus one view message per distinct view.             | `packages/game/src/session.ts:401-416`, `packages/game/src/engine.ts:320-351`    |
| Views          | Computed on the host per player. Personal inventories make 20 different views, so 20 messages.                         | `packages/game/src/engine.ts:353-375`                                            |
| Rate limit     | 60 messages a second per connection, burst 120. Counts every message.                                                  | `packages/relay-core/src/hub.ts:149`, `:444-452`                                 |
| Late joiner    | The room locks when play starts. Joins are refused.                                                                    | `packages/game/src/session.ts:421-422`, `packages/relay-core/src/hub.ts:512`     |
| Host migration | New host gets the checkpoint and commits once.                                                                         | `packages/relay-core/src/hub.ts:647`, `packages/game/src/session.ts:331-353`     |
| Load a save    | No hook. `setup` gets players, config, random and time only.                                                           | `packages/game/src/types.ts:41`, `packages/game/src/driver.ts:46-61`             |

What breaks first (ESTIMATE): 20 players each sending about 5 moves a second is
100 commits a second from the host. The limit is 60. Each commit also carries a
100 to 150 KB world. That is 10+ MB/s of upload before views. Movement waits a
full round trip per step, with no prediction.

To fix A you must broadcast inputs and let every device simulate. That is a new
lockstep runtime inside `@games/game`, which `docs/architecture.md:216-219` already
gives to the real-time runtime. So A is out.

## B: `@games/realtime`, as Boxed In uses it, with the cap raised

How it runs, read from the code:

| Item             | Value                                                      | Source                                                                                |
| ---------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Tick rate        | 30 a second                                                | `packages/realtime/src/types.ts:13`                                                   |
| Snapshot         | 15 a second, one shared message, positions only            | `packages/realtime/src/types.ts:17`                                                   |
| Save (commit)    | Whole round every 7 ticks, about 4.3 a second              | `packages/realtime/src/types.ts:19`                                                   |
| Save cap         | 48,000 bytes. Over it: not sent, sim pauses 500 ms ahead   | `packages/realtime/src/types.ts:50`, `packages/realtime/src/session.ts:537-541`       |
| Pause rule       | Host never runs more than 15 ticks past the confirmed save | `packages/realtime/src/types.ts:21-23`, `packages/realtime/src/simulation.ts:409-412` |
| Copy cost        | JSON clone of the round per save                           | `packages/realtime/src/simulation.ts:46`, `:474`                                      |
| Guest world copy | From a full game, kept current by reliable events          | `packages/realtime/src/types.ts:262-267`                                              |
| Own movement     | Predicted from unacked control samples                     | `packages/realtime/src/types.ts:268-278`                                              |
| Others           | Drawn 100 ms behind the newest snapshot                    | `packages/realtime/src/types.ts:39`                                                   |
| Seats            | 20, fixed at Start                                         | `packages/realtime/src/types.ts:41`, `:80-81`                                         |
| Full game resend | At most once a second per device                           | `packages/realtime/src/session.ts:60`, `:621-628`                                     |

What breaks first (ESTIMATE):

1. Host upload. A 150 KB world 4.3 times a second is about 650 KB/s (5 Mbit/s).
   A phone upload of 150 KB can take over 500 ms, so the sim hits the pause rule
   and stutters.
2. Guest copies of the factory. Belts and machines change every tick. Sent as
   events, that is thousands of changes a second in a large factory. Not sent,
   guests see a stale factory, and an owner who is not host saves stale data.

What must change in the runtime for B: make `SAVE_EVERY`, `MAX_AHEAD_MS`,
`MAX_SAVE_BYTES` and `MAX_FULL_GAME_BYTES` per-game settings
(`packages/realtime/src/types.ts:19-23`, `:50-52`), and fix the checks at
`packages/realtime/src/session.ts:405-420` and `:537-541`. The factory event
problem stays.

Boxed In fought the same cap (issues #13 to #16, all open): drop bullets from the
save, players as arrays (5.2 KB to 2.2 KB), rebuild loot from the seed, deflate
the state (19.9 KB to 5.1 KB). The seed idea is exactly what this game does for
terrain.

## C: the lockstep hybrid (Superseded)

**Superseded by owner leads (decision 56).** For the record: every device ran
the same whole-number factory step. Only player actions were sent. A world hash
caught drift. Any device could take over as host from its own copy. It was
rejected because owner leads keeps the factory on one device, so there is no
drift to catch and guests do less work.

### What a day is

Proposal: **one day is one real-time round.** Between days the room goes to the
lobby.

- The end of a round is the full save (decision 46).
- The owner can change day length there (decision 33).
- People can also join mid-day (decision 44). Mid-round joining does not exist
  in either runtime today (`docs/architecture.md:384`), so it is core work.
- Needs one hook: `setup` receives the previous day's state. The same hook loads a
  save. Today `setup` gets no previous state (`packages/realtime/src/types.ts:158-166`).

## Open question 8: save size

### Assumptions

- Terrain comes from the seed. Only changes are stored: chopped trees, planted
  trees, ore tiles with less left.
- Belts: `[tile, direction and item, count]`, one item kind per tile (decision 29).
- Building: `[type, tile, rotation, recipe, progress, inputs, outputs]`.
- Player: id, device id, name, position, 40 inventory slots `[item, count]`.
- Plain JSON, the way the relay carries it. No compression on the wire: binary
  frames are refused and deflate is off (`apps/relay/src/server.ts:323-324`, `:398-400`).
- Factory size per map is my guess of what 20 players build in a long run.

### Cost per thing (MEASURED, synthetic data)

| Thing                   | Bytes each |
| ----------------------- | ---------- |
| Belt tile               | about 12   |
| Building                | about 31   |
| Changed ore tile        | about 12   |
| Chopped or planted tree | about 6    |
| Player, 40 slots        | about 430  |

### Sizes (MEASURED on synthetic data, counts are ESTIMATE)

| Map                    | Players | Belts  | Buildings | Ore tiles | Trees | JSON   | Gzip   | Fits one frame? |
| ---------------------- | ------- | ------ | --------- | --------- | ----- | ------ | ------ | --------------- |
| Small 128 x 128        | 20      | 800    | 120       | 200       | 350   | 26 KB  | 7 KB   | Yes             |
| Medium 192 x 192       | 20      | 2,500  | 400       | 800       | 1,200 | 67 KB  | 20 KB  | Yes             |
| Large 256 x 256        | 20      | 6,000  | 1,000     | 2,000     | 3,000 | 153 KB | 43 KB  | Yes             |
| Worst custom 384 x 384 | 40      | 15,000 | 2,500     | 5,000     | 7,500 | 391 KB | 114 KB | **No**          |

Notes:

- 20 players' inventories are only about 9 KB. They are not the problem.
- Belts are about half of every save. Buildings come next.
- Save size follows **what is built**, not map size. Map size only lets a team
  build more.
- One frame (262,144 bytes, `packages/protocol/src/index.ts:211`) holds about
  10,000 belts plus 1,600 buildings in plain JSON. (ESTIMATE from the per-thing
  costs.) With no save cap (decision 43) this is no longer a limit on the
  factory. It only means the save must travel in chunks. See owner leads, part 3.
- Packing tiles as base64 columns would about halve the size. (ESTIMATE.) Keep it
  as a later lever, like Boxed In issue #16.
- JSON round trip of the large save: 1.7 ms here (MEASURED). A phone is maybe
  5 times slower, about 8 ms. (ESTIMATE.) Only paid on a join and at day end.
- Saved players nobody is matched to stay in the save (decision 36). Over many
  runs this list can grow. 40 records is still only about 17 KB.

### Map sizes

Decided by decision 53: small 128 x 128, medium 192 x 192, large 256 x 256, and
custom with no limit. To make "no limit" work, terrain is made from the seed per
chunk, only where it is needed. The ceiling on factory size is in owner leads,
part 5.

## Open question 11: how a save enters a new room

Settled by decision 54: the save loads on the owner's device, which opens a
normal room, with no protocol change. How it works with owner leads:

1. The owner creates a normal room. The creator is the first host
   (`packages/relay-core/src/hub.ts:499`, `:624-635`). Everyone else joins with
   `canHost: false`, so the owner stays host.
2. The owner picks a save in the lobby. The lobby shows only a summary: day,
   map, saved players. The whole save is **not** put in config, because config
   rides in every lobby view.
3. Joiners are matched to saved players (decision 20).
4. At Start the host calls `setup` with the save, on its own device. Its first
   commit holds only the small head, not the world. The relay takes any first
   seq (`packages/relay-core/src/hub.ts:722-726`).
5. Every other player downloads the save in the lobby before Start (decision 59),
   in compressed chunks. See owner leads, part 3.

`PROTOCOL_VERSION`: **no change**. No message type is added, every message stays
under 256 KiB, and the host may already send to any peer.

The save format has its own version, separate from the protocol (decision 22).

## Saves with no size cap (open question 25, Superseded)

**Superseded by owner leads (decisions 56 to 61).** For the record, the earlier
answer was:

| Topic       | Earlier answer                                                                                  | Now                                          |
| ----------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Host change | A new host rebuilds the world from its own copy plus a small relay head.                        | No host change. The owner is always host.    |
| Drift       | Rotating chunk hashes, repair one chunk, full resync as fallback.                               | Not needed. Only the owner runs the factory. |
| Joiner      | Host sends the world in compressed, paced chunks.                                               | Kept: owner leads, part 3.                   |
| Rejected    | Chunked relay checkpoint, relay base plus log, guest-to-guest sends (all need a protocol bump). | Still rejected.                              |

### Toy measurements

Still valid; used by owner leads, parts 3 and 5. A toy factory step (belts move
counts, machines craft) in Node on a desktop CPU. A real step does more work per
thing. My guess: 20 times the toy, and a mid-range phone 5 times slower than this
desktop. (ESTIMATE.) The "CPU" column is for one device running the factory, which
is now only the owner.

| Belts   | Buildings | Toy step (MEASURED) | Phone step, guess | CPU at 10 steps a second, guess | Save JSON (MEASURED) | Gzip (MEASURED) | Gzip time (MEASURED) |
| ------- | --------- | ------------------- | ----------------- | ------------------------------- | -------------------- | --------------- | -------------------- |
| 6,000   | 1,000     | 0.011 ms            | 1 ms              | 1%                              | 94 KB                | 20 KB           | 3 ms                 |
| 30,000  | 5,000     | 0.056 ms            | 6 ms              | 6%                              | 495 KB               | 93 KB           | 9 ms                 |
| 100,000 | 15,000    | 0.17 ms             | 17 ms             | 17%                             | 1.6 MB               | 293 KB          | 30 ms                |
| 300,000 | 50,000    | 0.52 ms             | 52 ms             | 52%                             | 5.2 MB               | 911 KB          | 84 ms                |

Parse of the 1.6 MB save: 11 ms here (MEASURED), about 60 ms on a phone (ESTIMATE).

Note: the real-time runtime clones the whole round with JSON on every save
(`packages/realtime/src/simulation.ts:46`, `:474`). With a world of several MB that
is far too slow 4.3 times a second, so the head-only save must not clone the
world. Typed arrays also do not survive a JSON clone. Decide the world's shape in
the first slice.

## The five-minute save

Dropped by decision 46, which replaces decision 34. Saves are made at the end of
each day and when the owner leaves on purpose (decision 55), from the owner's own
copy, into IndexedDB on the owner's device. A crash loses everything since the
last day end; that is accepted (decision 55).

## How each option meets the save decisions

Owner leads replaces column C (lockstep), which is kept for the record.

| Decision                          | A                                 | B                                       | Owner leads                              |
| --------------------------------- | --------------------------------- | --------------------------------------- | ---------------------------------------- |
| 17 client only                    | Yes                               | Yes                                     | Yes                                      |
| 18 owner keeps it                 | Host must send state to the owner | Owner may need a full game at each mark | Owner is host and holds the real state   |
| 19, 44 other group, join any time | Joins between rounds only         | Same                                    | Seats added mid-round + cached save blob |
| 20 who is who                     | Remap screen in react             | Same                                    | Same                                     |
| 21 settings lock                  | Game rule                         | Game rule                               | Game rule                                |
| 22, 23 versions                   | Save envelope + migrate hook      | Same                                    | Same                                     |
| 27, 28 export, take over          | File from the owner device        | Same                                    | Same                                     |
| 46, 55 day end and on leaving     | Rate limit breaks first           | Works                                   | Works, local to the owner                |
| 35 latest only                    | Yes                               | Yes                                     | Yes                                      |
| 36 unmatched items                | Kept in save                      | Kept in save                            | Kept in save                             |
| 43 no size cap                    | Breaks: whole state per commit    | Breaks: whole state per save            | Works: relay never holds the world       |
| 54 resume in a normal room        | Yes                               | Yes                                     | Yes, no protocol change                  |
| 59 lobby download                 | No path                           | No path                                 | Chunked, one upload for all              |
| 61 owner drop pauses              | n/a                               | n/a                                     | Yes: no other seat can host              |

## Risks

The owner-leads risks are in [owner leads, part 6](#6-top-risks-and-owner-decisions). These stay true too:

| Risk              | What can go wrong                                    | Check                                                        |
| ----------------- | ---------------------------------------------------- | ------------------------------------------------------------ |
| Save-resume drift | A resumed factory differs from one that never saved. | Test: run, save, load, run on; compare with an unbroken run. |
| Generator change  | Same seed, different map. Old saves break.           | Generator is part of the save format (decision 22).          |
| Desync (C)        | **Superseded.** Only the owner runs the factory now. | None needed.                                                 |

## Owner decisions needed

Earlier rounds are settled by decisions 42 to 61. Still open after owner leads:

| #   | Type | Question                                                                                                        | Suggested answer                                            |
| --- | ---- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1   | CORE | Should the owner's device also save when its tab is hidden, so a phone killing the tab does not lose the day?   | Yes. It is local and cheap. It adds to decisions 46 and 55. |
| 2   | CORE | May the player's own hotbar counts be synced all the time, not only when the inventory is opened (decision 57)? | Yes, a few bytes in the player's own area payload.          |
| 3   | GAME | Show save size, expected lobby wait and the owner's connection in the lobby?                                    | Yes                                                         |
| 4   | GAME | Recommend a desktop owner for very large factories, in the lobby text?                                          | Yes, a hint only, no limit (decision 60)                    |
| 5   | CORE | How long to wait for a dropped owner (open question 29)?                                                        | Two minutes, as proposed there                              |

## Measurement

Scripts: `size.mjs` and `tick.mjs` in this session's scratchpad (not kept in the
repo). `size.mjs` builds seeded synthetic saves with the shapes above, then
measures JSON size, gzip size and clone time. `tick.mjs` times a toy
whole-number factory step, a world hash, gzip and parse. Real factories have more repeated patterns, so real gzip will be
smaller. JSON size depends only on the counts and shapes.
