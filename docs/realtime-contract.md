# Real-time contract

The fixed interfaces of the real-time runtime, as built. Background:
[architecture.md](architecture.md), "Real-time games". The first game on it is Boxed In
([boxed-in-plan.md](boxed-in-plan.md)). How to write a game: [games/README.md](../games/README.md).
Changing an exported type here changes every real-time game.

| File                               | What it fixes                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------ |
| `packages/game/src/driver.ts`      | `PlayDriver`, `LiveDriver`, `DriverContext`, `createSessionCore`                     |
| `packages/realtime/src/types.ts`   | `defineRealtimeGame`, `RoundState`, constants                                        |
| `packages/realtime/src/wire.ts`    | Every guest ⇄ host message                                                           |
| `packages/realtime/src/worker.ts`  | Page ⇄ simulation messages, `runRealtimeWorker`, `workerPort`, `inProcessSimulation` |
| `packages/realtime/src/client.ts`  | `RealtimeHandle`, `RealtimeFrame`, `RealtimeView`, `RealtimeBoardProps`              |
| `packages/realtime/src/testing.ts` | `createRealtimeTable`                                                                |
| `packages/react/src/types.ts`      | `RealtimeGameModule`, `isRealtimeModule`                                             |
| `packages/protocol/src/index.ts`   | `RealtimePhase`, the optional `realtimePhase` on `commit`                            |

## Layers

| Layer                 | Does                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Session core (`game`) | One connection, one commit sequence, lobby, Start, End, back to lobby. Hands play to a `PlayDriver`.                           |
| Real-time driver      | Built inside `createRealtimeSession`. `mode: "realtime"`, `seatsAtStart: "connected"`, `maxPeers = maxPlayers`, `view = null`. |
| Page                  | Checks the wire, owns the worker, commits saves, sends and applies messages.                                                   |
| Worker                | Runs `parseControls`, `parseAction` and the rules. Owns `RoundState`. Numbers batches.                                         |
| Board (`react`)       | Draws. Talks only to a `RealtimeHandle`.                                                                                       |

## The driver slot (`driver.ts`)

- The checkpoint stays `SessionState`. The driver's play state sits in its `game` field.
- Messages with `k` "act" and "view" belong to the session; every other `k` goes to `live.message`.
- In a "realtime" driver, the session's own commits carry `realtimePhase`: Start "playing",
  End "ended", abort or back to lobby "lobby", lobby changes "lobby".
- While a live driver is "playing" the session makes no commit of its own. Peer and owner
  changes stay in memory; after the driver's next `ctx.commit` the session sends the changed
  view to the peers as separate reliable messages (not inside the commit: the roster would be
  in it twice and the largest game would not fit 32,000 bytes). A lost one is repaired by the
  next host's takeover commit. These carry no per-peer `ack` entries.
- During play the checkpoint keeps only `LIVE_MAX_REJECTS` (1) refused session action per peer
  (`MAX_REJECTS` otherwise): that is what keeps the worst legal commit (20 names of 32 three-byte
  characters) at 30,204 bytes. To make one kept refusal enough, a guest has at most one session
  command (`@ready`, `@config`, `@start`, `@lobby`) outstanding while its confirmed view is
  "playing": the next is sent only after the previous was answered (in order, retries included),
  so a refused command is never reported as accepted.
- The session's `@lobby` command carries the round id of the confirmed view the UI shows (`r` on
  the `act` message), never the host state's round (a host just promoted after a relay rollback
  can run another one). The host refuses it (`GameError`, "That round is already over") when it
  now runs another round, so neither a retry nor a click before the takeover is confirmed can
  abort a round its sender never saw.
- A live driver's takeover commit carries no `out`: the roster view and the per-peer `ack`
  entries follow it as separate reliable messages, acks first, then the body (as for roster
  changes during play), so it is as small as a periodic commit (30,202 bytes in the worst case,
  tested under 31,000). Turn-based takeover stays one atomic commit.
- **`out` on live commits (2C, d113).** A driver commit of a game without a `world` carries no `out`,
  as before. A game with a `world` puts its area pieces in the `out` of the run's own save commits
  (see "The world and the area"): one entry for one seat each, reliable and in order on that seat's
  socket. The part of the commit without `out` stays under `MAX_SAVE_BYTES`; the whole commit
  stays under `AREA_COMMIT_BYTES`. The takeover commit still carries none.
- `DriverContext` also gives a live driver `sentBytes()` and `queuedBytes()` (the net client's
  counters), `leaveRoom()` (the owner's `leave` without destroying the session) and
  `LiveDriver.commitRefused(seq)`: the relay answered a commit with an `error` that names its
  `seq`. An error without a `seq` never reaches it.
- At results a host that took over sends the authoritative final game (`f`, `x: 1`) to the
  round's connected seats; a guest's results check needs a copy of the round the result belongs
  to (`DriverContext.round()`), else it asks for a full game.
- `live.host` runs before the session's takeover commit; the session then saves `live.save()`.
- `SessionSnapshot.view` is `live.snapshot()` when a live part exists.
- `DriverContext.commit(play, out?)` saves during play (no `realtimePhase`). `commitOverhead(out?)`
  gives the bytes of the commit message without the play state, so the driver can check the
  whole size without encoding the state twice. `end(play)` commits once with phase "ended".
- `DriverContext.term()` changes on every link loss, reconnect, host change and phase change.
  Capture it when work starts and drop the work if it differs when it goes out.
- `PlayDriver.roundOf(play)` puts the round id in every view message, so a device that was
  away across back to lobby and a new Start sees a different round and calls `live.phase` again.
- Round id = `seq` of the Start commit.
- A live driver's view body is the same for everyone; each peer's `ack`/`rej` travel as separate
  `k: "ack"` entries placed before the body in `out`, so a recipient raises its action counter
  before the body flushes its queued actions. Answers (`acks`, `rejects`) of seats the relay has
  removed are pruned before every commit.
- `PlayDriver.view` of the real-time driver carries only the round's result (null while it runs),
  so a seat that waits for the next lobby sees the same results. `DriverContext.shared()` reads it.
- `viewOutgoing(driver, state, seq, me, peerIds, split)` builds the view entries of a session
  commit (Start, End, lobby, takeover). A driver commit carries none; `realtimeCommitMessage`
  in `@games/realtime/testing` builds exactly what a driver commit sends, for size checks.

## Constants (`types.ts`)

| Constant                 | Value   | Meaning                                                                                                             |
| ------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------- |
| `TICK_RATE`              | 30      | Simulation steps a second (`TICK_MS` 33.3 ms)                                                                       |
| `SNAPSHOT_EVERY`         | 2 ticks | One snapshot and at most one batch: 15 a second                                                                     |
| `SAVE_EVERY`             | 7 ticks | A save every 233 ms, about 4.3 a second                                                                             |
| `MAX_AHEAD_MS`           | 500     | Never send or play more than this past the last confirmed save (15 ticks)                                           |
| `CONTROL_HOLD_MS`        | 250     | Held controls end this long after the newest sample, by sample age                                                  |
| `MAX_CATCHUP_TICKS`      | 5       | After a stall; a longer gap is not simulated                                                                        |
| `CONTROLS_PER_SECOND`    | 30      | Guest samples                                                                                                       |
| `MAX_ACTIONS_PER_SECOND` | 10      | One-off actions, retries included                                                                                   |
| `IN_FRONT_STALE_MS`      | 1000    | A guest's "tab in front" flag counts for this long                                                                  |
| `HERE_EVERY_MS`          | 1000    | "I am here" from a visible device that waits for a host or a full game, or while the room has no host (seat or not) |
| `HISTORY_MS`             | 500     | Position history for lag compensation                                                                               |
| `INTERPOLATION_DELAY_MS` | 100     | Others are drawn this far behind the newest snapshot                                                                |
| `MAX_SEATS`              | 20      | Room size                                                                                                           |
| `MAX_SAVE_BYTES`         | 48,000  | Whole encoded `commit` without `out` (the head, with a `world`)                                                     |
| `MAX_FULL_GAME_BYTES`    | 48,000  | Whole encoded full-game message                                                                                     |
| `SNAPSHOT_TARGET_BYTES`  | 1,500   | Target for 20 players; not enforced                                                                                 |
| `NEAR_BYTES`             | 4,096   | One seat's `near` value, encoded (`world` games). Bigger: reported once per run, the snapshot goes without it       |

Area transport (games with a `world`, all in `types.ts`):

| Constant                      | Value   | Meaning                                                                                         |
| ----------------------------- | ------- | ----------------------------------------------------------------------------------------------- |
| `AREA_PIECE_BYTES`            | 8,192   | One piece measured as the whole relay `msg` it arrives in (UTF-8, wrapper and escapes included) |
| `AREA_WINDOW_BYTES`           | 16,384  | Area bytes in flight (sent, not acknowledged) to one seat                                       |
| `AREA_ACKS_PER_SECOND`        | 8       | A guest's acknowledgements a second at most                                                     |
| `AREA_COMMIT_BYTES`           | 64,000  | The whole commit, `out` included                                                                |
| `OWNER_UPLOAD_BYTES_PER_S`    | 230,000 | The owner page's one upload bucket (2 Mbit/s is 250,000)                                        |
| `OWNER_UPLOAD_BURST_BYTES`    | 65,536  | The bucket's burst                                                                              |
| `AREA_FLOOR`                  | 16,384  | Area gets only what is in the bucket above this                                                 |
| `AREA_COMMIT_ALLOWANCE_BYTES` | 40,000  | The most area bytes one commit carries                                                          |
| `AREA_SEAT_COMMIT_BYTES`      | 8,192   | The most area bytes one seat gets in one commit                                                 |
| `AREA_QUEUED_STOP_BYTES`      | 65,536  | While `queuedBytes()` is above this, no piece is placed                                         |
| `AREA_ACK_CREDIT_BYTES`       | 8,192   | Unacknowledged credit that makes a guest acknowledge                                            |
| `AREA_ACK_AFTER_MS`           | 250     | A guest acknowledges this long after its first unacknowledged piece                             |

The page also drops a control sample stamped more than 500 ms in the future, and shows
"waiting" after 1 s without anything from the host.

## `RoundState` (what a save and a full game carry)

`{ f: 1, round, tick, rng, seats, game, batch, acts }`. The runtime owns every field except
`game`. `seats` is the round's players in seat order, fixed at Start; a seat index is a position
in it. `batch` is the last batch number the state already contains. `acts` is each player's last
handled action and verdict. A game with a `world` also has `worldEpoch` (core-owned, never in the
game's head): 1 at Start, +1 each time a saved world is loaded; it names the area streams (`we`).
With a `world`, `game` is the head: small, committed every save tick, never the world's data.

## Messages (`wire.ts`)

Sent as the `d` of a relay `send`. The sender is the relay's `from`, never a payload field.
`r` = round id, `e` = host epoch.

| `k`    | From → to         | Channel  | Rate              | Carries                                                                                |
| ------ | ----------------- | -------- | ----------------- | -------------------------------------------------------------------------------------- |
| `c`    | guest → host      | volatile | 30 / s            | `r e g n t f c s?`: generation, sequence, sample time, in front, controls, shot timing |
| `a`    | guest → host      | reliable | up to 10 / s      | `r e n a s?`: action number, action, shot timing for melee                             |
| `rf`   | guest → host      | reliable | on a gap          | Round it has and last batch applied; asks for a full game                              |
| `here` | guest → "host"    | reliable | about 1 / s       | Nothing. The relay counts it as a sign of life, also when there is no host             |
| `s`    | host → all        | volatile | 15 / s            | `r e t a d n?`: tick, last handled control per seat, the game's snapshot, `near`       |
| `b`    | host → all        | reliable | up to 15 / s      | `r e b ev v`: batch number, events with ticks, verdicts                                |
| `f`    | host → all or one | reliable | when needed       | `e x s`: the whole `RoundState`. `x` 1 = a restore, 0 only at Start                    |
| `ar`   | host → one seat   | reliable | `out` of a commit | `world` games: `r we s q d`: one area piece, as an `out` entry of the live commit      |
| `aa`   | guest → host      | reliable | at most 8 / s     | `world` games: `r we s cid q g reset?`: acknowledges the stream, reports cache news    |

Checks:

- The host drops guest messages for another round, another epoch, a seat that is not in the
  round, an older input generation, doubles, older and future sequence numbers, and anything
  from a device it has not sent a full game in this term.
- Guests accept host messages only when `from` is the host the relay names and `e` is its epoch.
- Input generation `g` = relay ms when the page's connection opened. It only grows, also across
  a reload, so the host can tell new from late.
- A guest applies each batch number once, in order. A gap sends `rf`.
- Both `x` values clear effects; only `x: 1` sets `frame.restored`.
- Controls carry `z: 1` when they are the neutral stand-in sent while input is off, or while the
  board has not called `setControls` since the last clear (round change, restore, link change,
  detach); the simulation then reports `TickInput.fresh: false`. `fresh` is also false for an expired, missing or
  disconnected sample, so a game can tell "aim 0" from "no sample".
- Gameplay broadcasts (`s`, `b`, `f` at Start) go to the round's seats only, always as an explicit
  id list and never `"all"` (the relay's roster can already hold a guest the host does not know);
  a seat that waits for the next lobby gets none, keeps no round copy, and its frames are empty.
  Any visible, connected device, seat or not, may become host and serve the round without ever
  getting a gameplay view itself.
- A host's full game that arrives before the device's first view (a reload) is kept and installed
  when the phase arrives; at results the session also sends the view before the device's full game.
- The committed result (the session's view) wins over a locally cached one at "ended"; the cache
  is dropped on every phase or round change.
- A batch whose `applyEvent` throws is a gap: logged once, the batch number does not advance, a full
  game is requested at once (the host's own page asks its own simulation).
- A seat gets at most one requested full game a second (a join or rejoin is always served);
  requests that arrive while the worker is copying share that copy.
- `setControls` with a shot latches it: the next control sample adds that shot's timing once even
  if the board already replaced it; the sample's controls are always the newest held ones, so a
  released trigger is never sent as held. Rules must fire one shot for a latched timing even when
  the sample's fire flag is false (`TickInput.shots`), still honouring cooldown and magazine. Held controls and the latch are cleared on every round change, restore,
  end and link change.

## Page ⇄ simulation (`worker.ts`)

Every message carries `sim`, the id of the run. The page drops anything from another run.

| Page → simulation                                                                   | Simulation → page                                                                                                                          |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `start` (new round), `load` (saved round, with `missing` seats)                     | `snapshot` (every 2 ticks), `batch` (when there is something)                                                                              |
| `full` (asks for the current round)                                                 | `full` (after `start`, after `load`, on request)                                                                                           |
| `controls`, `action` (already checked by the page)                                  | `save` (every 7 ticks), `over` (round ended), `waiting`, `error`                                                                           |
| `connected`, `gone`, `confirmed` (relay stored the save of a tick), `clock`, `stop` |                                                                                                                                            |
| `areaWant`, `areaAck`, `areaReset` (`world` games, see "The world and the area")    | `save` also carries `area: [{ seat, pieces, s? }]`; `captured` carries `save`                                                              |
| `hold`, `rebind`, `unhold` (`world` games, see "World lifetime")                    | `captured` without an `id` answers `rebind`, with `bytes`                                                                                  |
| `hidden { hidden }` (`world` games: the owner's page hides or shows)                | A flag of its own: no tick while set; clearing it re-anchors (no catch-up); never cleared by `hold`, `unhold`, `resume` or a capture pause |

- A `load` knocks out every missing seat first, then checks the winner.
- `SimulationPort` is `post`, `listen`, `terminate`. `workerPort(worker)` wraps a real `Worker`;
  `inProcessSimulation(definition, { clock })` is the same loop with no worker, for tests and
  local play.
- A `save` and a `full` carry `bytes`, the UTF-8 size of the state, so the page can check the
  whole message size without encoding the state again.
- The game's worker file is two lines: `runRealtimeWorker(game)`. The module names it with
  `createWorker`.

## The board (`client.ts`)

- `handle.setControls(controls, shot?)`: held controls; the runtime samples the newest 30 times
  a second. `shot` is only the muzzle and aim; the runtime adds the two shown snapshot ticks and
  `frac`.
- `handle.act(action, shot?)`: resolves `{ outcome, message? }`; outcome is "accepted",
  "refused" or "cancelled".
- `handle.frame()`: once per animation frame. `latest`, `shown { from, to, frac }`, `predicted`,
  `events` (drained), `near` (drained: `{ tick, at, d }` for every `near` value of this seat since
  the last frame, oldest first; at most 30 are kept), `restored`, `game`.
- `handle.follow(target | "next")`, `handle.detach()` (safe twice).
- `RealtimeView` (low rate): `round`, `seat` (null = waits for the next lobby), `game`, `result`,
  `overlay` ("waiting", "switching-host", "reconnecting" or null), `inputEnabled`, `spectate`.
- `GameShell` branches on `isRealtimeModule`. It calls `createRealtimeSession(definition,
  { createSimulation: () => workerPort(module.createWorker()) })` online and omits
  `createSimulation` for local play. `session.attach()` on mount and `handle.detach()` on unmount;
  under StrictMode there is still one socket, one writer and one worker. The worker belongs to
  the session, not to the board.

## The fixed owner and late joiners (opt-ins)

Both are opt-in on the definition (`owner: "fixed"`, `lateJoin: true`); a game without them is
unchanged. How to use them: [games/README.md](../games/README.md). Relay side:
[architecture.md](architecture.md).

- **Owner state.** The relay's `owner` message and `RoomInfo.fixedOwner` give `{ creator, waitMs,
  deadline, loading }`. `deadline` (relay clock) not null: the owner is away; guests freeze and
  count down with `serverNow()`. `loading`: the owner is back (`room { ownerBack }`) and its
  world is not playable yet. Neither: play goes on. `ownerWaitMs(config, game)` is the wait
  length; the worker posts it when it changes, the page evaluates it when no run is active.
- **The `ready` mark.** Only a commit marked `owner: "ready"` ends Loading (and a running
  countdown). The owner's page marks a commit only when it is host in this term, visible, and has
  a playable head: in `lobby` and `ended` its takeover commit; in `playing` the run's first commit
  after its first `full`. A hidden page marks `owner: "away"`: the run stops and the countdown
  starts. From `ownerBack` to the first `ready` the page repeats its last commit every 2 s
  (heartbeat) to keep the relay watchdog fed.
- **Seat lifecycle (`lateJoin`).** A join in a running round is _pending_: a roster entry only, no
  game data and no input accepted; pending is derived (a roster peer not in the head's
  `seats`), never stored. The owner's tap (`session.letIn`) is the only way in: at the next tick
  boundary the worker applies departures first (`playerGone`, the seat leaves `seats`, `seatGen`
  goes up by one), then admissions in arrival order: `admit(state, player)` (a string keeps the
  joiner pending and goes to the owner and to the joiner as `{ k: "pj", why }`), then the seat is
  appended, `seatGen` goes up by one and `playerJoined` runs. The joiner gets its `full`, snapshots and
  input only after the relay's `committed` for the head that holds it. A socket drop is not a
  departure.
- **`seatGen` and `sg`.** `Round.seatGen` (absent without `lateJoin`) is the seat generation, +1 on
  every admission or removal. A core `seats { g, seats }` event in the batch tells guests, which
  take their seat index from the installed round's `seats`. Snapshots carry `sg`; a guest applies
  one only when `sg` equals its `seatGen`, and asks for a full game (`rf`) when a higher one is not
  followed by the `seats` event within 1 s. A `full` always resets both.

## The world and the area (opt-in, 2C)

Opt-in on the definition: `world: WorldDef<Head, World, Controls, Config, Cache>` (`types.ts`),
which needs `owner: "fixed"` and excludes `saves` (both checked in `defineRealtimeGame`, which
derives the 2B `saves` hooks from the world's `toSave`, `fromSave` and `meta`, over `WorldSave`
`{ head, world }`, so the store and the shell work unchanged). A game without `world` is
unchanged. Generics: `World` (the host-only object) and `Cache` (a guest's cache) come last.

| Hook of `WorldDef`                                                          | Runs                   | Does                                                                                                                                                                                                 |
| --------------------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create({ config, seed, save })`                                            | worker, at `load`      | Builds the world: new from `seed` (`save` null) or from a loaded world's save data                                                                                                                   |
| `area(world, head, seat, controls \| null, budget)`                         | worker, at a save tick | Pieces of whole items for a seat the page asked for, nearest first; `budget` only by the last item                                                                                                   |
| `near(world, head, seat, controls \| null)` (optional)                      | worker, each snapshot  | What only this seat gets with the snapshot (`n`), for every connected seat; null for nothing. See "Near"                                                                                             |
| `areaAck(world, seat, news)` / `areaReset(world, seat)`                     | worker, between ticks  | The seat's cache news / its stream restarted: forget what it holds                                                                                                                                   |
| `toSave(head, world)`                                                       | worker, at a capture   | The save's data; head and world from one tick boundary; never on a save tick                                                                                                                         |
| `fromSave(data, ctx)` returning `{ head, world }`                           | page (2B's checks)     | Validates strictly; `world` is the world's save data (plain JSON), not the live world                                                                                                                |
| `meta(head)`, `migrate`, `rejoin`, `checkKept`, `fits`, `supportsGenerator` | page                   | As in `GameSaves`, over the head (`rejoin(saved, currentHead, ctx)`)                                                                                                                                 |
| `cache: { create, apply, reset, news }`                                     | page                   | The guest's cache: `apply(cache, d)` takes pieces in order and returns true when an item was installed or dropped; `reset` drops partial items only; `news` returns what changed since the last call |

Seats in these hooks are player ids. `tick`, `action`, `playerJoined`, `playerGone` and
`playersGone` get `ctx.world`; it is never JSON-cloned and never sent, and a save tick never
serialises it. `controls` is the seat's last accepted sample (not a stand-in), kept per seat
apart from the held input: a drop does not clear it. `predict(snapshot, seat, controls, head,
cache)` gets the page's cache of this round as its fifth argument (`undefined` without a world);
a new round makes a new cache, a world epoch change keeps it until new items replace it.

**Near.** A world nobody needs whole can give every seat a value of its own with each snapshot (also
the last one of a round). A seat with a value gets its own `s` with `n` in it, to that one id; the
seats without one share one `s` as before. So it stays one `s` per tick per seat, and the owner's
page takes its own value the same way. It is volatile: a lost or late snapshot loses its `near` too,
so a value must not build on the one before it. A throw counts as null (reported once).

Two limits to plan for. The relay takes 300 messages a second from a host (120 until Crime or Die
needed more), and every `s` of its own is one: 8 players make about 110 a second, with a batch at
every snapshot 125 to 130. And `near` comes out of the same upload bucket as the area, which is the
one that waits: 8 players with 2,000 bytes each leave the guests' area nothing.

**The board reads the same cache.** A `world` game's board gets `areaCache` (the object `predict`
gets, changed in place) and `areaVersion` (a number that moves on every install or drop and on a new
round's cache) in `RealtimeBoardProps<…, Cache>`; the shell re-renders the board when it moves
(`RealtimeSession.area`: `get()`, `version()`, `subscribe()`). Both are undefined without a `world`.
`RealtimeGameModule` takes `World` and `Cache` after `Scratch`. The owner's page hiding does not end
a `world` run: the worker gets `hidden` and keeps its world (games without `world` still stop the run).
The chat's `seatColours` is an array by seat index or a function `(player, seat) => colour | undefined`
(`SeatColours`; `undefined` falls back to the shell's colour).

**The page asks, the worker answers at a save tick.** After each save the page posts `areaWant
{ seats: [{ seat, budget, s }] }` for every seat with an empty queue, a request open for none
and room in its window, and for its own seat. The worker answers in its next `save` message,
`area: [{ seat, pieces, s }]`; an answer for a stream that was reset since (`s`) is dropped.
The owner's own seat takes its pieces straight into its cache (no relay, no window, no
bucket) and posts the news to the worker as `areaAck` at once.

**Pieces.** A piece is the `d` of `{ k: "ar", r, we, s, q, d }`: round, world epoch, the seat's
stream number, the piece number in the stream from 1. It is measured as the whole `msg` the guest
receives; over `AREA_PIECE_BYTES` it is a game bug (reported once, dropped, the stream reset).
A piece is queued, then submitted (numbered and charged to the window when its commit was sent),
then accepted (the relay's `committed` for that commit). A commit is refused only by an `error`
that names its `seq`, or by a `committed` for a later `seq`; either resets the stream of every
seat with pieces in it. An error without a `seq` never resets anything.

**Pacing.** One bucket of `OWNER_UPLOAD_BYTES_PER_S` (burst `OWNER_UPLOAD_BURST_BYTES`) is
charged before each save with the growth of `sentBytes()`, all owner traffic alike; it may go
below zero. Only area waits: a commit's allowance is `min(AREA_COMMIT_ALLOWANCE_BYTES, tokens -
AREA_FLOOR)`, 0 while `queuedBytes()` is above `AREA_QUEUED_STOP_BYTES`, and never more than the
room left under `AREA_COMMIT_BYTES` after the head. Inside it: at most `AREA_SEAT_COMMIT_BYTES`
a seat, a seat only while its bytes in flight plus the piece fit `AREA_WINDOW_BYTES`, seats take
turns. Snapshots, batches and the head are never held back. A `world` game serves a guest's
recovery full game at most once per save tick.

**Guest.** `(r, we, s, last)` and a `cid` random per page load. Older stream: dropped, no
credit. Newer `r`, `we` or `s`: adopted (`last` 0, partial items dropped). `q <= last`: dropped,
acknowledged again. A gap: partial items dropped, the next ack has `reset: 1` and goes at once.
`q = last + 1`: credit, `cache.apply`. The ack `{ k: "aa", r, we, s, cid, q, g, reset? }` goes at
`AREA_ACK_CREDIT_BYTES` of credit, `AREA_ACK_AFTER_MS` after the first unacknowledged piece, or with
news; at most `AREA_ACKS_PER_SECOND` a second.

**Owner table.** A valid ack (current `r`, `we`, `s`, `q` below the next piece number) releases the
window and posts `g` to the worker. A reset ack is handled first; a new `cid` resets too. A stale
ack is ignored whole. A reset is `s + 1`, numbering from 1, nothing in flight or queued, and
`areaReset`. Every stream resets on a term change, a new run, a seat that is back, and a new
world epoch.

**Missing save after a reload.** The checkpoint holds only the head, so there is no same-room
fallback to it: when 2B's load settles `missing` or `invalid`, the owner's page installs
nothing, commits nothing new and leaves the room (the relay closes it). `RealtimeView.saveLost`
and `RealtimeSession.saveLost()` say why (`"missing"` or `"invalid"`);
`WORLD_SAVE_LOST_MESSAGE` is the text the shell shows. A world is never rebuilt from the head: when
a run of a `world` game does end (W7 below, a failed rebind, a worker error), Retry and Leave show
(`loadFailed`) and what loads next is 2B's.

**A world that takes long to make.** `create` runs in one go, so the worker hears nothing until it is
done: seconds for a big map, many more on a phone. Until its first message the page commits the head
again every 2.1 s, so the relay's watchdog (3 s) leaves the owner alone, and the 2 s of a rebind
(`REBIND_TIMEOUT_MS`) do not run yet. After `WORLD_MAKE_TIMEOUT_MS` (2 minutes) the run fails, with
Retry and Leave.

### World lifetime (the retained worker)

The world and its worker live as long as the owner's page, not as long as one session `term`
(games without `world` keep today's behaviour: a term change ends the worker). `Run.mode` is
the page's state of the run; the worker keeps two flags, `hostHeld` (the states below) and 2B's
capture pause (`captureHeld`), and each message clears only its own.

| State      | Worker                                     | Page                                                                                                       |
| ---------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| running    | ticks                                      | forwards inputs, sends snapshots, batches, saves and area                                                  |
| held       | no ticks, timer cancelled                  | forwards nothing; drops every worker output but `keep`                                                     |
| rebinding  | no ticks; answers `rebind` with `captured` | drops everything but the `captured` of the new run id                                                      |
| confirming | no ticks                                   | has committed the capture; `connected`/`gone` apply at the held tick; full-game requests wait in `fullFor` |

| #   | Event                                                                                           | Next       | Page action                                                                                                                                                                                                                                                                                                                                                            |
| --- | ----------------------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W1  | the term ends (status, any `host` event, output fails `runValid`)                               | held       | post `hold`; clear the term records but keep the run; reset every area stream                                                                                                                                                                                                                                                                                          |
| W2  | `host` with `isHost`, playing, same round, checkpoint tick <= the page's newest head            | rebinding  | new run id `id'`, new term and epoch; post `rebind {sim: id', missing, offset}` (`missing` = the run's own seats the relay no longer lists); `live.save()` stays the newest head (never the checkpoint), so the takeover commit never moves the relay back. The worker keeps its own seating and `seatGen`; the page reads the seats from W3's `captured` (`lateJoin`) |
| W3  | `captured` (no `id`) of `id'`                                                                   | confirming | measure against `MAX_SAVE_BYTES`; `ctx.commit(head)` with `ready` (visible) or `away`; the page's newest head is the capture. No link (`seq` null): stay, W5 follows                                                                                                                                                                                                   |
| W4  | `committed(n)`, `n` >= the capture's `seq`, same term                                           | running    | post `unhold {sim, tick}`; reset every area stream; serve the owner's full game and queued ones. A duplicate finds the run running                                                                                                                                                                                                                                     |
| W5  | the term ends in rebinding or confirming                                                        | held       | as W1; an older `captured` or `committed` is dropped                                                                                                                                                                                                                                                                                                                   |
| W6  | `host` without `isHost` and no host named                                                       | held       | wait (the page's `here` makes the owner host again, W2)                                                                                                                                                                                                                                                                                                                |
| W7  | another round or phase, a newer checkpoint tick, another host named, `phase`, `closed`, dispose | ended      | `stopRun`; the worker answers a pending disk capture first                                                                                                                                                                                                                                                                                                             |

Refusal is proven, never timed. A relay `error` that names the capture's `seq` sends the run from
confirming back to rebinding under a new run id (`worldEpoch` + 1 again), at most
`MAX_REBIND_REFUSALS` (5) times per host term; the next refusal fails the run (`loadFailed`, the
worker ends through the teardown drain). Retry of a `world` run loads again (2B: the newest device
save), it never restarts from a head. A worker `over` ends the round in every mode but held. The
rebind does not re-base the upload bucket: the takeover and capture commits are charged. A `committed` for a later
`seq` (the heartbeat or the takeover commit) confirms it (W4). A capture with no `error` and no later
`committed` waits; a dead link ends the term (W5). The 2A `ready` mark counts as sent only on its
`committed` and not after a later `away`: the session takes it back on an `error` that names the
marked commit or a `committed` for a later `seq`, so the retry carries it again.

Worker messages (`worker.ts`):

| Message                         | Guard                                                     | Worker action                                                                                                                                                                                                                                                                            |
| ------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hold`                          | none                                                      | `hostHeld`; cancel the timer; drop the outbox, unflushed events and verdicts (verdicts stay in `acts`, a retried action gets its stored answer)                                                                                                                                          |
| `rebind {sim, missing, offset}` | `hostHeld`, `sim` newer than the run's                    | take `sim`; clear every seat's held input; the `missing` seats it still has depart (`lateJoin`: `seatGen` + 1 each, `playerGone` once; a repeat finds them gone, seating and `seatGen` never go back); `worldEpoch` + 1; answer one `captured {sim, state, bytes}` (no `id`). May repeat |
| `connected`, `gone`             | held                                                      | applied at the held tick; no tick runs; their events are dropped, the next full game carries them                                                                                                                                                                                        |
| `confirmed`                     | held                                                      | raises `confirmedTick`; never unpauses                                                                                                                                                                                                                                                   |
| `unhold {sim, tick}`            | `hostHeld`, `sim` = the run's, `tick` = the captured tick | `confirmedTick` = `tick`; `hostHeld` off; `paused` off; re-anchor (the held time is not caught up). A stale or duplicate one is ignored. Never ends the capture pause                                                                                                                    |
| `resume` (2B)                   | `captureHeld`                                             | ends the capture pause only; never `hostHeld`                                                                                                                                                                                                                                            |

2B disk captures are their own reply: `captured` with the request `id`, matched by that id alone and
never fenced by the run id or by held state, so a held run saves its held tick and a rebind that
moves the run id does not drop the answer. A `world` page that loses its link keeps its worker and
still writes its `linkLost` save (no pause). Teardown (W7, dispose, Leave, finish) answers a pending
disk capture, at most `CAPTURE_TIMEOUT_MS`, before it ends the worker. A rebind with no `captured`
in `REBIND_TIMEOUT_MS` (2,000 ms, counted from when every pending disk capture has answered) fails
the run: `loadFailed`, the worker ends. A finalization fence keeps the capture pause through W4
(`unhold` does not clear it); `cancel()` resumes it in any state.

Test helpers (`testing.ts`): `block(player, direction, match)` loses any message,
`rewriteUp(player, change)` changes or loses what a page puts on its socket (so the relay refuses
a commit for real), `setQueuedBytes(player, n)` sets `queuedBytes()`, `sendUp(player, message)`,
`duplicateConfirmations()` delivers every `committed` twice.

## Decisions

| Decision                                                                                                            | Why                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Checkpoint stays `SessionState`; the play state sits in `game`                                                      | Turn checkpoints keep their shape; one writer, one seq                                                                |
| Driver = pure hooks + optional live part                                                                            | The turn engine is just the pure hooks; only real-time needs a loop                                                   |
| Round id = seq of the Start commit                                                                                  | Unique and growing per room, also after a restore (seq gap); no new checkpoint field                                  |
| Runtime owns `tick`, `rng`, `seats`, `batch`, `acts`; the game owns `game`                                          | Verdicts, numbering and determinism are the same for every real-time game                                             |
| Guests apply events with `applyEvent`                                                                               | A full game is installed, then batches are applied; inventories must stay current                                     |
| Board passes only muzzle and aim; the runtime adds `from`, `to`, `frac`                                             | Shot timing then always matches what `frame()` showed                                                                 |
| Frames are pulled per animation frame                                                                               | 60 fps data never goes through React state                                                                            |
| Input generation = relay ms when the connection opened                                                              | Only grows across reloads, so the host can tell new from late                                                         |
| Verdicts go in the shared batch to everyone                                                                         | One message instead of 20; verdicts are small                                                                         |
| `act` resolves `{ outcome, message? }`                                                                              | Three outcomes, plus the refusal text for a toast                                                                     |
| Rules mutate in place; no copy per action                                                                           | 20 players × 10 actions/s × 32 KB copies is too much; rule: validate first                                            |
| Room size = `maxPlayers` (20) for real-time                                                                         | The relay refuses seat 21 by itself                                                                                   |
| `here` goes to `"host"` also when there is none                                                                     | The relay counts any game message as a sign of life before dropping it                                                |
| `playersGone` is optional and replaces `playerGone` after a host change                                             | A new host knocks out all missing seats together, then picks the winner; seat-list order decides nothing              |
| `roundOf` puts the round id in the view message                                                                     | A device away across back to lobby and a new Start notices the new round                                              |
| `commitOverhead` on `DriverContext`                                                                                 | The driver checks the whole message size without encoding the state twice                                             |
| Save and full game are checked against 48,000 bytes encoded                                                         | Too big: logged once, not sent; the host keeps running but its save does not advance (it pauses at `MAX_AHEAD_MS`)    |
| Who stores action verdicts: the runtime, in `RoundState.acts`                                                       | They are saved with the round, so a retry after a restore learns the answer                                           |
| A throwing `action` is refused ("Something went wrong"); a throwing `tick` is logged once and the tick still counts | A retry must not crash every next host; 30 throwing ticks in a row (1 s) fail the run as before                       |
| An action's verdict is "registered", not always "got it" (Boxed In pick-ups)                                        | The game emits an event (`claimLost`) to the loser; a deferred verdict would need a bigger contract                   |
| A live `playerGone` is settled by the game at the end of the next tick (Boxed In)                                   | Same-tick knock-outs are ranked together, so a leave cannot decide which of two swings counts                         |
| Abort = the owner's back to lobby during "playing"                                                                  | One rule for end and abort                                                                                            |
| Who may be followed is the rules' `spectate`; the camera is runtime state                                           | `view.spectate` and `handle.follow`                                                                                   |
| `predict` returns only a position                                                                                   | Aim is local and needs no prediction                                                                                  |
| Several firing samples in one tick: `TickInput.shots` lists all, oldest first                                       | Most games use the last                                                                                               |
| Watchdog's tried-set clears on the host's second accepted commit in an epoch                                        | The first commit is the takeover commit any live page makes, even with a stuck worker; only the second shows progress |

## Worker bundling

Turbopack bundles `new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })` from the
transpiled game package, in `next dev` and in the static export. Requirements: the game package
and `@games/realtime` are in `transpilePackages` (`apps/web/next.config.ts`), and the
`new Worker(new URL(...))` expression sits in the game's own module file, written exactly that way.

## Known soft spot

`applyEvent` repeats rule logic on guests; a missed event means a stale HUD until the next full
game. Boxed In has a test that applies a round's events to a Start copy and compares the result.
