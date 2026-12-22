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
| `MAX_SAVE_BYTES`         | 48,000  | Whole encoded `commit`                                                                                              |
| `MAX_FULL_GAME_BYTES`    | 48,000  | Whole encoded full-game message                                                                                     |
| `SNAPSHOT_TARGET_BYTES`  | 1,500   | Target for 20 players; not enforced                                                                                 |

The page also drops a control sample stamped more than 500 ms in the future, and shows
"waiting" after 1 s without anything from the host.

## `RoundState` (what a save and a full game carry)

`{ f: 1, round, tick, rng, seats, game, batch, acts }`. The runtime owns every field except
`game`. `seats` is the round's players in seat order, fixed at Start; a seat index is a position
in it. `batch` is the last batch number the state already contains. `acts` is each player's last
handled action and verdict.

## Messages (`wire.ts`)

Sent as the `d` of a relay `send`. The sender is the relay's `from`, never a payload field.
`r` = round id, `e` = host epoch.

| `k`    | From → to         | Channel  | Rate         | Carries                                                                                |
| ------ | ----------------- | -------- | ------------ | -------------------------------------------------------------------------------------- |
| `c`    | guest → host      | volatile | 30 / s       | `r e g n t f c s?`: generation, sequence, sample time, in front, controls, shot timing |
| `a`    | guest → host      | reliable | up to 10 / s | `r e n a s?`: action number, action, shot timing for melee                             |
| `rf`   | guest → host      | reliable | on a gap     | Round it has and last batch applied; asks for a full game                              |
| `here` | guest → "host"    | reliable | about 1 / s  | Nothing. The relay counts it as a sign of life, also when there is no host             |
| `s`    | host → all        | volatile | 15 / s       | `r e t a d`: tick, last handled control per seat, the game's snapshot                  |
| `b`    | host → all        | reliable | up to 15 / s | `r e b ev v`: batch number, events with ticks, verdicts                                |
| `f`    | host → all or one | reliable | when needed  | `e x s`: the whole `RoundState`. `x` 1 = a restore, 0 only at Start                    |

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

| Page → simulation                                                                   | Simulation → page                                                |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `start` (new round), `load` (saved round, with `missing` seats)                     | `snapshot` (every 2 ticks), `batch` (when there is something)    |
| `full` (asks for the current round)                                                 | `full` (after `start`, after `load`, on request)                 |
| `controls`, `action` (already checked by the page)                                  | `save` (every 7 ticks), `over` (round ended), `waiting`, `error` |
| `connected`, `gone`, `confirmed` (relay stored the save of a tick), `clock`, `stop` |                                                                  |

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
  `events` (drained), `restored`, `game`.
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
