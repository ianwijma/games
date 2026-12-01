# Real-time contract

The fixed interfaces the Boxed In agents build against, in parallel. The plan is
[boxed-in-plan.md](boxed-in-plan.md). Changing an exported type here needs the lead's OK.

| File                               | What it fixes                                                    |
| ---------------------------------- | ---------------------------------------------------------------- |
| `packages/game/src/driver.ts`      | `PlayDriver`, `LiveDriver`, `DriverContext`, `createSessionCore` |
| `packages/realtime/src/types.ts`   | `defineRealtimeGame`, `RoundState`, constants                    |
| `packages/realtime/src/wire.ts`    | Every guest ⇄ host message                                       |
| `packages/realtime/src/worker.ts`  | Page ⇄ simulation messages, `runRealtimeWorker`, ports           |
| `packages/realtime/src/client.ts`  | `RealtimeHandle`, `RealtimeFrame`, `createRealtimeSession`       |
| `packages/realtime/src/testing.ts` | `createRealtimeTable`                                            |
| `packages/react/src/types.ts`      | `RealtimeGameModule`, `isRealtimeModule`                         |

## Who builds what

**R2/R3, session core** (`packages/game/src/{driver,session,engine}.ts`).
Implement `createSessionCore` and `turnDriver`. `createSession(game, o)` becomes
`createSessionCore({ game, driver: turnDriver(game), ...o })`. The existing turn tests,
`createTable` and a checkpoint from the old code must work unchanged. The core:
routes room messages with `k` "act" and "view" to itself and all others to `live.message`;
passes `realtimePhase` on its own commits when `driver.mode === "realtime"` (Start "playing",
end "ended", back to lobby or abort "lobby", lobby changes "lobby"); never commits by itself
while a live driver is "playing" (peer and owner changes stay in memory and go out with the
driver's next `ctx.commit`); calls `live.host` before its takeover commit and saves
`live.save()` in it; sets `SessionSnapshot.view` to `live.snapshot()` when a live part exists,
else to the view message's `game`. Round id = seq of the Start commit. R3 then works in the
same files, after R2.

**R5–R10, runtime** (`packages/realtime/src/*`). Implement `runRealtimeWorker`,
`workerPort`, `inProcessSimulation`, `createRealtimeSession` (core + an internal real-time
`PlayDriver<RoundState<S>, RealtimeView<S>, C>` with `seatsAtStart: "connected"`,
`maxPeers = maxPlayers`, `view = null`, `isOver = false`) and `createRealtimeTable`. The page
checks the wire (round, epoch, sender from the relay, generation, order, action rate); the
worker runs `parseControls`, `parseAction` and the rules, owns `RoundState` and numbers
batches. The host's own page consumes its worker's snapshots, batches and full games through
the guest path. Until R2 lands, build against `driver.ts` and test with in-process ports.

**S1–S8, rules** (`games/boxed-in/src/game.ts`, rules modules, `src/worker.ts`). One
`defineRealtimeGame` export. `tick` never throws; `action` checks everything before its first
change. Shots fired since the last snapshot go in your `Snapshot`. Write `applyEvent` for every
event (guests rely on it), `createScratch` that fills the history from the given state (S4),
`playerGone` that knocks out once, `result` with the S8 tie-break, `spectate`, and `predict`
(movement only). Test the pure functions directly; use `createRealtimeTable` once R6 exists.
Player ids are relay peer ids; seat index = position in `RoundState.seats`.

**R11, shell** (`packages/react/src/*`). `GameShell` branches on `isRealtimeModule`. For a
real-time module: `createRealtimeSession(module.definition, { createSimulation: () =>
workerPort(module.createWorker()), ... })`, reuse `Room`'s lobby, count only connected seats
for Start, render `Board` edge to edge with `RealtimeBoardProps`; `session.attach()` on mount,
`handle.detach()` on unmount (StrictMode: still one socket, one writer, one worker; the
worker belongs to the session, not the board). Local play: omit `createSimulation`.

**C1–C9, client** (`games/boxed-in/src/Board.tsx`, `src/client/*`). Use only
`RealtimeBoardProps`. Call `handle.frame()` once per animation frame and draw others with
`shown.from → shown.to` at `shown.frac`, your token at `predicted`. On `restored` clear every
effect. Call `setControls` whenever input changes, with a `Muzzle` on firing samples; neutral
controls on blur and pointer cancel. HUD, overlay and spectate read `view` (low rate).

## Decisions

| Decision                                                                 | Why                                                                                        |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Checkpoint stays `SessionState`; the play state sits in `game`           | Turn checkpoints keep their shape; one writer, one seq                                     |
| Driver = pure hooks + optional live part                                 | The turn engine is just the pure hooks; only real-time needs a loop                        |
| Round id = seq of the Start commit                                       | Unique and growing per room, also after a restore (seq gap); no new checkpoint field       |
| Runtime owns `tick`, `rng`, `seats`, `batch`, `acts`; the game owns `game` | Verdicts, numbering and determinism are the same for every real-time game                |
| Guests apply events with `applyEvent`                                    | The plan installs a full game then applies batches; inventories must stay current          |
| Board passes only muzzle and aim; the runtime adds `from`, `to`, `frac`  | Shot timing then always matches what `frame()` showed                                      |
| Frames are pulled per animation frame                                    | 60 fps data never goes through React state                                                 |
| Input generation = relay ms when the connection opened                   | Only grows across reloads, so the host can tell new from late                              |
| Verdicts go in the shared batch to everyone                              | One message instead of 20; verdicts are small                                              |
| `act` resolves `{ outcome, message? }`                                   | The plan's three outcomes, plus the refusal text for a toast                               |
| Rules mutate in place; no copy per action                                | 20 players × 10 actions/s × 32 KB copies is too much; rule: validate first                 |
| Room size = `maxPlayers` (20) for real-time                              | The relay refuses seat 21 by itself                                                        |
| `"I am here"` goes to `"host"` also when there is none                   | R4: the relay counts any game message as a sign of life before dropping it                 |

## Ambiguities in the plan and how they are resolved

- "The full-game message is marked as a restore": every copy has `x: 1` except the one sent at
  Start (`x: 0`). Both clear effects; only `x: 1` sets `frame.restored`.
- "100 ms behind the newest snapshot" vs "the two snapshot ticks being shown": the runtime
  picks the pair around `newest − INTERPOLATION_DELAY_MS` and gives it as `frame.shown`.
- Several firing samples per tick: `TickInput.shots` lists all, oldest first; most games use
  the last.
- Who stores action verdicts: the runtime, in `RoundState.acts`, not the game.
- Abort = the owner's back to lobby during "playing".
- Spectating: who may be followed is the rules' `spectate`; the camera choice is runtime state
  (`view.spectate`, `handle.follow`).
- Owner grace during play: tracked in memory, saved with the next driver save, announced at
  results through the normal view messages.
- `predict` returns only a position; aim is local and needs no prediction.

## Open risks

- Next 16 must bundle `new Worker(new URL("./worker.ts", import.meta.url))` from a
  transpiled workspace package. Check early (R11/A4); fallback: a worker file under `apps/web`.
- R2 and R3 both edit `session.ts`; run them one after the other.
- `applyEvent` duplicates rule logic on guests; a missed event means a stale HUD until the next
  full game. S8 should test that applying a round's batches to its Start copy equals the host.
