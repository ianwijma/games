# Slice 2A: owner leads

Step 2, first slice. Mostly core. Ends at demo D3. Needs [1b-factory.md](1b-factory.md).

## Goal

The owner's device is always the host and the owner role never moves. If the owner drops or goes to the background, everyone pauses and waits with a countdown. Players can join in the middle of a day, with an optional approval by the owner.

## Before code

No gate.

## Scope

### Core: `@games/game` (d116)

- An opt-in on the game definition: `owner: "fixed"`. Default is today's behaviour.
- With it: `OWNER_GRACE_MS` (`packages/game/src/engine.ts:113`) is not applied and the owner role never passes on. When the owner presses Leave, the room closes for everyone ("The owner closed the world", d48). A dropped owner stays the owner.
- Works for turn-based and real-time games. Other games keep the 15 s grace.
- The relay, not the guests, decides when the owner is gone (see "Core: `@games/relay-core`, `@games/protocol`, `@games/net`"). A guest's own timer only shows the relay's deadline.

### Core: `@games/realtime`

- An opt-in on the definition: `host: "owner"` (requires `owner: "fixed"`). The owner creates the room with `fixedOwner` (relay section below). The relay, not the client, decides who may host: in such a room only the creator's seat. Other devices still send `canHost: false` (d56, d67), but the relay stores `canHost: false` for every seat but the creator's whatever the device sends. Thread the options through `GameShell` and the session (`packages/game/src/session.ts:939-948`).
- No hidden-tab handoff for such a game (`packages/realtime/src/session.ts:849-862`); the relay refuses `handoff` in such a room too.
- **Owner away.** Guests read the relay's owner state (`RoomInfo.fixedOwner` in the welcome, then the `owner` message; relay section). While its `deadline` is not null, guests freeze the picture, ignore their controls and show the waiting screen counting down to `deadline` with `serverNow()`. Its length comes from a definition hook `ownerWaitMs(config)` (d61, d65, d68), which the owner passes to the relay. No guest runs its own timer. When the relay closes the room, guests see "The owner did not come back" (d61).
- **Owner loading (d150).** While `loading` is true (`deadline` is null then), guests stay frozen with their controls ignored, and show "(Owner) is back, loading the world" with Leave and no countdown. When `deadline` is null and `loading` is false, play goes on.
- **Owner ready (the hook point for 2B and 2C).** The relay ends the owner loading state (and a running countdown) only on the owner's first accepted playable head: a commit marked `owner: "ready"`. The owner's page marks a commit `ready` only when all three hold: (1) it is host in the current term; (2) its page is visible; (3) it has a playable head. In phase lobby the playable head is the session's takeover commit (`packages/game/src/session.ts:353`). In a running round it is the first head the page commits under this term from a world it holds: in 2A the run's first commit after its worker loaded the round (the run's first `full`, `packages/realtime/src/session.ts:477`); with 2B's `restore`, the restored head `R` (2B, "Same-room recovery", Install step 5); with 2C's retained worker, its rebind commit (2C, "World lifetime"). A takeover commit that only republishes the relay checkpoint never carries `ready` (`packages/game/src/session.ts:330-376`); it carries no mark while the page is visible (2B's holding commits too). 2B and 2C change what makes the head playable, never this rule. A hidden page marks its commits `owner: "away"`.
- **Owner back (d150).** The countdown stops as soon as the owner's connection is back, not when its world is loaded. The relay cannot see visibility, so the page tells it: when the owner's visible page is host while the relay's `deadline` is not null (the welcome after `resume`, an election, or the page becoming visible again), it sends `room { ownerBack: true }` at once, before its takeover commit. The relay drops the deadline and enters Loading (relay table). A hidden page sends none: it is still away (d117). There is no timed extension.
- **Loading heartbeat.** From `ownerBack` until its first `ready` commit in this term, the owner's page repeats its last commit every 2,000 ms (the session's takeover commit, or 2B's holding commit): unmarked while visible, `owner: "away"` once hidden. It keeps the relay watchdog fed in Loading (relay section), so a slow load keeps its term. Core, `@games/realtime` (2B's holding repeat is this timer).
- **Load failure.** The run's worker posts `error` before its first full (`packages/realtime/src/session.ts:565-568`), or 2B's install fails. The owner sees "The world could not be loaded." with "Retry" and "Leave". Retry starts the run again from the same head (2B: from the kept load). Leave is the owner's `leave`: the room closes with `owner-left`. The heartbeat goes on meanwhile, so the room stays in Loading and guests keep "(Owner) is back, loading the world". No timer closes the room in Loading (d150); guests can Leave.
- **Owner in the background (d117).** When the owner's page is hidden: (2B adds the save here), pause the simulation, commit the head with `owner: "away"`, so the relay starts the countdown. When it is visible again: send `ownerBack` (the countdown stops), run on; the next commit carries `owner: "ready"`. If the room closed meanwhile (`bye` with `why: "owner-gone"`, or `room-not-found` on resume), the owner sees "Everyone left while you were away".
- **Join mid-round (d44, d125).** An opt-in on the definition: `lateJoin: true`, sent to the relay as `create { lateJoin: true }`. The relay keeps a playing room open up to `maxPeers` (= `maxPlayers`) with its lock policy (relay section); the host never sends a separate unlock. The relay seat exists at once, but the joiner is only on the roster (pending, next bullet). The owner's let-in is applied at a tick boundary in the one order of "Admission" below: the guards, then the optional `admit` hook, then the seat is added and `playerJoined(state, player, ctx)` runs. Only after the relay's `committed` for that head does the seat get full, snapshot and area delivery ("Seat lifecycle" below). **Admission reserve (d143).** An optional hook `admit?(state, player): string | null`; `player` is the let-in as the owner sent it (2B adds the picked character). A string refuses: the seat stays pending (no timeout, as below), nothing in the round changes, and the owner's let-in prompt shows the string. Mine or Die returns "The world is full for this version." when `bound` with the new seat's footprint (plus a new character's record, 2B) would pass `worldLimitBytes` (1B, "The bound", the one formula). A seat that was already admitted and reconnects is not admitted again, so `admit` is not called for it. Test (`createRealtimeTable`): at the limit a let-in is refused and the joiner stays pending with no game data; after a building is removed the next let-in passes; a let-in and a `place` taking the last bytes on one tick: the let-in passes (admissions run before the tick's actions) and the `place` is refused.
- **Pending joiners (d125, d140).** With `lateJoin`, a seat that joins a running game is always pending first: a roster entry only, not in the round's seats, no game, snapshot or area data, no input accepted. The pending device sees "Waiting for the owner". No timeout. Pending is not stored anywhere: it is derived ("Seat lifecycle"), so a reload of the joiner or a re-announcement of the host (new epoch) keeps it pending; only a let-in admits it, and a let-in is the owner's tap or, with no real choice and approval off, the host's own (d162, below). A seat that was already admitted and reconnects is not asked again. A join during a day shift or while the owner is away stays pending and is shown to the owner when play is on again. A definition hook `approveJoiners(config): boolean` decides only whether the owner's prompt has a "Refuse" button (which kicks the seat). In 2A the prompt is a plain "Let in"; 2B turns it into the character pick, and picking a character lets the seat in. **No choice, no prompt (d162).** The owner is asked only when there is a real choice. 2A has none (no characters), and 2B has none when no saved character is free (2B "Characters"). Then: approval off, the host issues the let-in itself for each such pending seat, which enters "Admission" at the next tick boundary like a tap (the same guards, `admit` and order; a failed step leaves the seat pending, and the host tries again at the next boundary); approval on, the prompt is the plain yes/no ("Let in", "Refuse", d125, d140). With a real choice (2B), the pick is needed with approval off and on. The auto let-in is not stored: a takeover re-derives it from the roster, and a let-in lost before `committed` is simply issued again by the new host.
- Kick stays as today; the owner can kick at any time.

#### Seat lifecycle (`lateJoin`)

Who holds the truth:

| What                            | Held by                                                                                         |
| ------------------------------- | ----------------------------------------------------------------------------------------------- |
| Who is in the room              | The relay roster (`RoomInfo.peers`).                                                            |
| Who plays, in seat order        | The committed head: `Round.seats` plus a new `Round.seatGen`, +1 on every admission or removal. |
| Pending                         | Derived: a roster peer not in the head's `seats` while the phase is not lobby. No flag.         |
| A departed player's game record | The game state, through the game's `playerGone` hook.                                           |

| State        | Event                                     | Guard                                                                                                       | Next         | Action                                                                                                                                                                                                                                                                                       |
| ------------ | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (none)       | `join` while phase playing                | room not locked, roster below `maxPeers`                                                                    | Pending      | Relay seat and welcome. The host gets `peer join`; it sends nothing.                                                                                                                                                                                                                         |
| Pending      | owner's let-in (2B: character pick)       | at a tick boundary, after departures: "Admission" step 1 (guards) passes and step 2 (`admit`) returns null. | Admitted     | "Admission" step 3. A failed step changes nothing: P stays pending and the prompt stays.                                                                                                                                                                                                     |
| Admitted     | `committed` for the first head holding P  | same term                                                                                                   | Seated       | Only now the host sends P its full (`restore: 1`, with `seats` and `seatGen`), adds P to `ready` and to the snapshot and area audience. From here P's input is accepted.                                                                                                                     |
| Admitted     | the term ends before that `committed`     |                                                                                                             | Pending      | The checkpoint lacks P; P never got a full. The next takeover sees P in the roster and not in `seats`: the owner is prompted again.                                                                                                                                                          |
| Pending      | P sends controls, an action or `rf`       |                                                                                                             | Pending      | Dropped by the host: P is not in `seats` or `ready` (`packages/realtime/src/session.ts:578`, `:604`); `rf` from a non-seat is ignored too.                                                                                                                                                   |
| Pending      | P reloads (`resume`), or a new host epoch |                                                                                                             | Pending      | Nothing: P is still not in `seats`.                                                                                                                                                                                                                                                          |
| Pending      | refuse (kick) or P leaves                 |                                                                                                             | (none)       | The relay removes the seat. The head never held P.                                                                                                                                                                                                                                           |
| Seated       | socket drop                               |                                                                                                             | Disconnected | As today: `connected: false`, the seat and its index stay, `resume` works (`packages/relay-core/src/hub.ts:550-560`). Not a departure.                                                                                                                                                       |
| Disconnected | `resume`                                  |                                                                                                             | Seated       | A full as today. No prompt.                                                                                                                                                                                                                                                                  |
| Seated (any) | `leave` or kick                           |                                                                                                             | Departed     | The relay removes the seat (`hub.ts:562-586`); the host posts `gone` to the worker.                                                                                                                                                                                                          |
| Departed     | next tick boundary                        |                                                                                                             | (removed)    | `playerGone` runs; P leaves `seats`; `seatGen` +1; the core drops P's wire records (input track, held controls, shots, its ack entry, `acts[P]`, `ready`, fronts, `fullFor`, `fullAt`, action times); a `seats` event. The game's record of P stays as its hook decides (Mine or Die below). |
| (takeover)   | a head seat missing from the roster       |                                                                                                             | Departed     | Removed at the first tick of the run (today such seats are only knocked out, `packages/realtime/src/session.ts:449-450`).                                                                                                                                                                    |
| (takeover)   | a roster peer missing from the head       | phase not lobby                                                                                             | Pending      | Covers a join that raced Start or arrived while there was no host.                                                                                                                                                                                                                           |

- **One tick, one order.** At a tick boundary the worker applies departures first, then admissions, then runs the tick (actions in seat order, then the rules). A leave and a new join in the same tick never hold five seats at `maxPlayers` 4.
- **Admission.** The only path from Pending to Admitted. For each let-in that reached the worker since the last tick, in arrival order:
  1. Guards: P in the roster, P not in `seats`, `seats` below `maxPlayers`, play on (not a day shift, not the owner away). A failed guard changes nothing: P stays pending and the prompt stays.
  2. `admit(state, P)` when the definition has it. A string: P stays pending, the prompt shows the string, nothing in the round changes.
  3. Append P to `seats`, `seatGen` + 1, run `playerJoined(state, P, ctx)` (2B attaches the picked character here), emit a core `seats { g, seats }` event in that tick's batch.
  4. The head holding P is committed; P is Admitted until the relay's `committed` for it (table above).

- **Seat order on guests.** For a `lateJoin` round a guest's seat index is its index in the installed round's `seats`, not in `ctx.players()` (`packages/realtime/src/session.ts:316`), which stays the Start list. The `seats` event updates `seats` and `seatGen` in batch order.
- **Indexed snapshots.** The snapshot gets `sg`, the seat generation it was built under. A guest applies a snapshot (its game data and its acks `a`, `packages/realtime/src/wire.ts`) only when `sg` equals its installed `seatGen`. A higher `sg` with no `seats` event within 1 s makes it send `rf`. A full always resets `seats` and `seatGen`.
- **Start race.** A join that reaches the relay before the Start commit is a lobby seat; if the host's Start list missed it, it is a roster peer not in `seats`: pending. A join after the Start commit finds the room open (lock policy) and is pending. The room is never locked in between.

### Core: `@games/relay-core`, `@games/protocol`, `@games/net`

Today nothing closes a room when its owner is gone: a voluntary leave removes one seat (`hub.ts:562-567`), an empty room keeps its seats for the empty-room TTL (30 minutes, `hub.ts:144`, `:616-619`), and alarms wait for a future host (`hub.ts:775-786`). Election trusts the `canHost` each device sends (`hub.ts:624-629`, `:840`), and a resuming owner is made host at once, before its page has a world (`hub.ts:546-547`, `:640-657`). So a fixed owner needs the relay to bind the creator and enforce the end. All of it is opt-in and backward compatible (d113, no `PROTOCOL_VERSION` bump; the lead records the decision).

**Wire (all optional).**

| Where                | Field                                                                                                                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create`             | `fixedOwner?: { waitMs }`: an integer from 10,000 to 3,600,000, else `bad-message`. `lateJoin?: true`: real-time rooms only.                                                              |
| `commit`             | `owner?: "away" \| "ready"`. Ignored in a room without `fixedOwner`.                                                                                                                      |
| `room` (client)      | `ownerWaitMs?` (same range), `ownerBack?: true`. Host only, like every `room` field.                                                                                                      |
| `RoomInfo` (welcome) | `fixedOwner?: { creator, waitMs, deadline: number \| null, loading: boolean }`, `lateJoin?: true`.                                                                                        |
| New server message   | `{ t: "owner", deadline, loading, waitMs }`, to every connected seat on each change. A client that does not know it ignores it: `packages/net/src/client.ts:385-448` has no default case. |
| `bye`                | Always `reason: "room-closed"` (the owner who sends `leave` gets `left`), with `why: "owner-gone" \| "owner-left"`. `ByeWhy` gains the two values.                                        |

Old clients already forget the token on `room-closed` and resolve `leaveConfirmed` on it (`packages/net/src/client.ts:232`, `:395-401`), so no new `reason` is added. `@games/net` checks the new fields' types (a wrong type is ignored), keeps `room.fixedOwner` current from `owner`, emits an `owner` event, and gains `commit(..., owner?)` and `setRoom({ ownerWaitMs, ownerBack })`. `@games/game`'s session passes the realtime runtime's `owner` mark through to `client.commit` (`packages/game/src/session.ts:416`).

**Creator binding.** In a `fixedOwner` room the creator's seat id is stored as `creator`. Host candidates are that seat only, when connected and not removed by the watchdog (`hub.ts:624-629`). Every other seat gets `canHost: false` at join, whatever it sent. `handoff` is refused with `bad-message`. The creator cannot be kicked: only the host kicks, and not itself (`hub.ts:572`).

**Owner state machine (relay).** One deadline per wait. `D` is the deadline. Present: the owner plays. Waiting(D): the owner is gone or hidden; the countdown runs. Loading (d150): the owner's visible page is back as host but has no playable head yet; no countdown and no timer that closes the room.

| State      | Event                                                                                                                                             | Guard                                                  | Next                             | Action                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Present    | room created                                                                                                                                      |                                                        | Present                          | `deadline: null`, `loading: false`.                                                                                                              |
| Present    | any host change (`setHost`, `hub.ts:640`): the creator drops, resumes on a replaced socket, or the watchdog removes it                            |                                                        | Waiting(`now + waitMs`)          | Broadcast `owner`. Watchdog off.                                                                                                                 |
| Present    | commit with `owner: "away"`                                                                                                                       | current epoch                                          | Waiting(`now + waitMs`)          | Broadcast `owner`. Watchdog off.                                                                                                                 |
| Present    | `room { ownerBack }`                                                                                                                              |                                                        | Present                          | Ignored, no error.                                                                                                                               |
| Waiting(D) | another drop, host change, `away` or watchdog                                                                                                     |                                                        | Waiting(D)                       | Nothing: the same deadline, also across re-election.                                                                                             |
| Waiting(D) | `room { ownerBack }` from the creator as host                                                                                                     | current socket and epoch (`hub.ts:406-422`), `now < D` | Loading                          | D is dropped. Broadcast `owner` with `deadline: null`, `loading: true`. Arm the watchdog.                                                        |
| Waiting(D) | commit with `owner: "ready"` stored                                                                                                               | current epoch, `now < D`                               | Present                          | Broadcast `owner` with `deadline: null`, `loading: false` before the commit's `out` is delivered. Arm the watchdog.                              |
| Waiting(D) | the timer fires, or any intake for the room sees `now ≥ D` first: a message, `join`, `resume`, a snapshot                                         |                                                        | Closed                           | `bye { reason: "room-closed", why: "owner-gone" }` to every connected seat, pending ones too; delete the room with its seats, tokens and alarms. |
| Loading    | `room { ownerBack }` again                                                                                                                        |                                                        | Loading                          | Ignored, no error.                                                                                                                               |
| Loading    | commit with no `owner` mark (the heartbeat)                                                                                                       | current epoch                                          | Loading                          | Stored as a plain commit; it re-arms the watchdog (`hub.ts:740`).                                                                                |
| Loading    | commit with `owner: "ready"` stored                                                                                                               | current epoch                                          | Present                          | Broadcast `owner` with `loading: false` before the commit's `out` is delivered. The watchdog stays armed.                                        |
| Loading    | commit with `owner: "away"` (the page went hidden while loading)                                                                                  | current epoch                                          | Waiting(`now + waitMs`)          | A fresh full wait. Broadcast `owner`. Watchdog off.                                                                                              |
| Loading    | any host change: the creator drops, resumes on a replaced socket, or the watchdog removes it (no commit for `WATCHDOG_MS`: a hung or frozen page) |                                                        | Waiting(`now + waitMs`)          | A fresh full wait. Broadcast `owner`. Watchdog off.                                                                                              |
| any open   | the creator sends `leave`                                                                                                                         |                                                        | Closed                           | The creator gets `bye left`; every other seat `room-closed` with `why: "owner-left"`; delete the room. 2B's save comes before the `leave`.       |
| any open   | `room { ownerWaitMs }` from the host                                                                                                              | in range                                               | unchanged                        | New `waitMs` for the next wait; a running D keeps its length (d130).                                                                             |
| Waiting(D) | relay restart                                                                                                                                     | `D > now`                                              | Waiting(D)                       | Restored as is.                                                                                                                                  |
| Waiting(D) | relay restart                                                                                                                                     | `D ≤ now`                                              | Closed                           | Not restored; counted as expired. A later `resume` gets `room-not-found`.                                                                        |
| Present    | relay restart                                                                                                                                     |                                                        | Waiting(`restore time + waitMs`) | Every seat comes back disconnected (`hub.ts:282`), so the owner is gone.                                                                         |
| Loading    | relay restart                                                                                                                                     |                                                        | Waiting(`restore time + waitMs`) | The same: the owner is disconnected. Its page resumes, sends `ownerBack` again and is back in Loading.                                           |

- **Why a fresh wait after Loading.** The countdown that ran ended at the owner's return (d150), so a new drop or hide is a new wait, as from Present. A page that crashes on every load can repeat this; each return needs a live, visible owner page, and guests can Leave at any time.
- **Watchdog.** Off while Waiting: the deadline bounds the wait. On in Loading and Present. In Loading the owner's heartbeat commit every 2,000 ms ("Loading heartbeat") re-arms it (`WATCHDOG_MS` 3,000, `hub.ts:117`), so a slow load never loses its term. A page that hangs while loading sends nothing for 3 s and is removed, which is a host change: a fresh wait, so a hung page cannot keep guests waiting with no countdown. Its next game message makes it a candidate and host again (`hub.ts:412-417`); a visible page then sends `ownerBack`.
- **Lost and stale messages.** `ownerBack` and the `ready` commit travel on the owner's socket in that order, so the relay sees them in that order. One lost with its socket changes nothing: the drop is a host change (Waiting keeps D; Loading starts a fresh wait), the `resume` makes the owner host again and the page sends both again. A duplicate `ownerBack` is ignored; a duplicate `ready` is a plain commit. An `ownerBack` or `ready` from a replaced socket is refused (`hub.ts:406-407`); one from an old epoch gets `stale-epoch` (`hub.ts:421-422`).
- **Late timers.** Every intake checks `now ≥ D` before anything else, so a timer delayed by a busy or paused process cannot let an `ownerBack`, `ready`, `join` or `resume` in after the deadline. The owner's page then gets `room-not-found` and shows "Everyone left while you were away"; a guest shows "The owner did not come back". Loading has no D, so no timer runs in it.
- **Snapshot.** `RoomSnapshot` gains optional `fixedOwner: { creator, waitMs, deadline, loading }` and `lateJoin` (`packages/relay-core/src/snapshot.ts:7-26`; `SNAPSHOT_FORMAT` stays 1). `roomProblem` checks them: `creator` is one of the room's seats, `waitMs` in range, `deadline` null or a number, `loading` a boolean and false when `deadline` is a number; a bad value skips that room. Every change bumps `revision` (`hub.ts:241`), so the state file is rewritten. An older relay reading the file drops the fields: the room runs on without closure until its empty-room TTL, and guests still cannot host because their stored `canHost` is false.
- **Lock policy (`lateJoin`).** The lock is derived from the phase inside the same commit that sets the phase (`hub.ts:727-739`): `locked = phase === "ended"`, so lobby and playing stay open. Without `lateJoin` it stays `phase !== "lobby"`. In a `lateJoin` room a `room { locked }` from the host is refused with `bad-message`: one rule, no separate unlock and no window in which a Start commit locks the room. `maxPeers` still caps the roster, pending seats included. `lateJoin` is in the welcome and the snapshot.

Tests (`createTable`, or the hub's fake clock where no game is needed; each named by its interleaving):

- `drop then expire`: a solo owner drops; the room closes at D with `owner-gone`; pending guests get it too.
- `frozen tab`: the owner goes silent in play; the watchdog removes it and starts D; no guest is elected; the room closes at D.
- `resume and ready 1 ms before D`: the room is kept and the deadline cleared.
- `back at D − 1 s, slow load`: the owner resumes at D − 1 s and sends `ownerBack`; guests get `deadline: null`, `loading: true`; heartbeat commits every 2 s for 60 s; the room is kept past D, no watchdog removal, the epoch does not change; `ready` gives `loading: false`.
- `ownerBack after D, before the timer runs`: the fake clock passes D without running timers; `ownerBack` finds the room closed.
- `resume while hidden`: the owner resumes, commits `away`, sends no `ownerBack`; the room closes at the first D.
- `drop while loading`: Loading, then the socket drops: a fresh D of the full `waitMs` from the drop; no `ownerBack` again closes the room at that D; a resume and `ownerBack` before it is Loading again.
- `hidden while loading`: Loading, then a commit `away`: a fresh D; the room closes at it unless `ownerBack` comes first.
- `hung page while loading`: Loading, no commit for `WATCHDOG_MS`: the watchdog removes the owner, a fresh D starts; its next message makes it host again and `ownerBack` returns to Loading.
- `load failure keeps Loading`: Loading with heartbeats and no `ready` for 30 minutes (fake clock): the room stays open, no `bye`; the owner's `leave` then closes it with `owner-left`.
- `duplicate ownerBack`: a second one in Loading and one in Present change nothing; one on a replaced socket is refused, one with an old epoch gets `stale-epoch`.
- `re-election keeps D`: drop, resume (hidden, no `ownerBack`), drop again, watchdog removal: D never moves.
- `ready after D, before the timer runs`: the fake clock passes D without running timers; the `ready` commit finds the room closed and the owner's `resume` gets `room-not-found`.
- `stale ready`: a `ready` commit on a replaced socket and one with an old epoch change nothing.
- `guest says canHost`: a guest joins with `canHost: true`; the owner drops; no guest becomes host; a `handoff` from the owner is refused.
- `owner leaves`: the owner gets `left`; two guests and a pending one get `room-closed` with `owner-left`; the room is gone.
- `wait changed in a countdown`: D keeps its old length; the next wait uses the new one.
- `relay restart`: a Waiting room keeps D; a Present or Loading room starts D at restore; a D that passed while the relay was down drops the room and `resume` gets `room-not-found`; a bad `fixedOwner` skips the room.
- `lateJoin lock`: the Start commit leaves the room open, phase ended locks it, `room { locked }` is refused, the snapshot keeps `lateJoin`.
- A room without the opt-in is unchanged: the existing hub, snapshot and relay tests pass as they are.

Socket tests (`apps/relay/src/server.test.ts`, `restart.test.ts`, real WebSocket and `@games/net` clients): a fixed-owner room through create, join, resume, an owner drop, the `owner` message, `ownerBack` and Loading, closure with `owner-gone`, and a relay restart that keeps D. Both with a new client and with a legacy client that sends none of the new fields and ignores `owner`: the legacy guest forgets its token on `room-closed`, its `leaveConfirmed` resolves on `owner-left`, and its roster matches the new client's.

### Core: `@games/react`

- The waiting screen (paper slip: "Waiting for (owner)…", countdown, Leave), the loading slip ("(Owner) is back, loading the world", Leave, no countdown, d150), the owner's load error ("The world could not be loaded.", Retry, Leave), the "let in" prompt for the owner, the pending screen for a joiner, the "world closed" screens. All in the table look (design.md, "The room is constant").

### Game: Mine or Die

- Opt in: `owner: "fixed"`, `host: "owner"`, `lateJoin: true`.
- Settings changeable in game by the owner (d130): owner wait 1, 2, 5 or 10 minutes (default 2), owner approves joiners (default off). They go into the owner menu from 1B and the lobby.
- `playerJoined`: the new player spawns next to the pit with an empty inventory (d89). Saved characters come in 2B.
- `playerGone` for a departed seat (leave or kick, not a socket drop): the figure leaves the map; the player's record (inventory, today's numbers for the day report) stays in State, out of reach (as d36 does for 2B's unassigned characters). Kept records count in 1B's `bound` (the seat stays in `seats`). 2B turns such a record into an unassigned character.
- Still 1 to 4 players (20 comes in 2C).

### Version fences

`gameVersion` is checked at join and resume: a different value gets `game-mismatch` (`packages/relay-core/src/hub.ts:509`; `packages/game/src/session.ts:745-749`). Step 1 is `version` 1. Every incompatible boundary gets its own integer, never reused for another shape, and the number belongs to the slice that first deploys that shape (`games/README.md:119`):

| Boundary                  | `version` | Why it is incompatible                                                       |
| ------------------------- | --------- | ---------------------------------------------------------------------------- |
| Step 1                    | 1         | Cached pages.                                                                |
| 2A                        | 2         | The head gains `seatGen` and seat removal; snapshots get `sg`; new settings. |
| 2B                        | 3         | Characters in State, a save envelope, the join prompt. See 2B.               |
| 2C                        | 4         | World leaves State, area payloads, events removed. See 2C.                   |
| First public Step 2 build | 4         | It ships 2C as merged. It bumps again only if the shape differs from 2C.     |
| 3A, 3B                    | 5, 6      | See 3A and 3B.                                                               |

A slice that deploys on its own (a preview, a test room) keeps its number. A cached page of another number is refused on join and resume with `game-mismatch`, and the page offers a reload, not a corrupt room. No `PROTOCOL_VERSION` bump: 2A's relay changes are optional fields and the validator drops unknown keys (`packages/protocol/src/validate.test.ts:8-18`). Deploy order: relay first, then the site, because an old relay would drop `fixedOwner`.

Tests (`createTable`, plus the relay's socket tests):

- A cached step 1 client (`version` 1, `PROTOCOL_VERSION` unchanged) creates, joins and resumes a step 1 room on the new relay as before. It joining a `version` 2 room gets `game-mismatch`, and the reverse too.
- Another game (Boxed In, a turn-based game) creates, joins, resumes and hands over the host on the new relay with no change, and its welcome carries no `fixedOwner` or `lateJoin`.
- A client that predates the optional fields (it never sends `fixedOwner`, `lateJoin`, the commit's `owner` or the `room` wait and `ownerBack`, and ignores the `owner` message) works in a room without the opt-in, and in a fixed-owner room ignores the field with no error.

## Out of scope

Saves of any kind, the character prompt, device ids (2B). Head-only save and streaming (2C).

## Tests

- `@games/game`: with `owner: "fixed"`, an owner gone for 60 s keeps the role; the owner's Leave closes the room; without the opt-in the 15 s grace still works (existing tests pass unchanged).
- `@games/realtime` with `createRealtimeTable`: kill the owner, guests freeze, no other host is elected; reconnect within the wait, the same game goes on with at most 0.5 s replayed. Let the wait run out: the relay closes the room and guests leave with the message. Owner hidden: pause, countdown, visible again resumes. Late join: in a three-seat room a fourth joins and is pending with no game data, then enlisted at a tick boundary and sees the full game; a fifth is refused (`maxPlayers` 4). Pending survives a reload of the joiner and a host re-announcement; an admitted seat that reconnects is not prompted; a join during a shift or away stays pending. Approval off and on: pending, let in, refuse (a refused seat is kicked and never gets game data).
- `@games/realtime`, owner ready and seat lifecycle (`createRealtimeTable`, each named by its interleaving):
  - `slow takeover`: the owner's page becomes host with a run whose first `full` takes longer than `WATCHDOG_MS`; it sends `ownerBack` before its takeover commit; guests show "(Owner) is back, loading the world" and stay frozen; heartbeat commits every 2 s keep the term; no commit carries `ready` before the first `full`, the session's takeover commit carries none, and the first run commit after it ends Loading. The same with the page hidden: no `ownerBack`, only `away`, and the room closes at D.
  - `load failure, Retry`: the worker posts `error` before its first `full`; the owner sees "The world could not be loaded." with Retry and Leave; heartbeats go on and guests stay in Loading; Retry starts the run again and its first run commit carries `ready`. Leave instead closes the room with `owner-left`.
  - `hidden during the load`: the page goes hidden after `ownerBack`, before `ready`: its heartbeat is marked `away`, a fresh countdown starts; visible again sends `ownerBack` and the load goes on.
  - `fourth seat replaced ten times`: `maxPlayers` 4; a guest leaves, a new one joins and is let in, ten times. `seats` never exceeds 4, `seatGen` rises by 2 per cycle, no wire record of a departed seat is left, every snapshot's `a` has one entry per seat, and the departed players' records stay in State.
  - `leave and let-in on one tick`: the departure is applied first; the let-in passes.
  - `owner drops between let-in and committed`: the joiner stays pending, never receives a full, and is prompted again after the owner returns.
  - `join races Start`: a join reaching the relay just before and just after the Start commit; both end pending, and the relay never sends `room { locked: true }` in between.
  - `join while no host`: a join during the owner wait is pending after the takeover; a seat that left while there was no host is removed at the first tick.
  - `pending guest sends input`: controls, an action and `rf` from a pending seat; the worker gets none and the seat gets no game data.
  - `snapshot before seats event`: a guest gets a snapshot with a higher `sg` before the batch with the `seats` event; it skips it and applies the next one after the event; with the batch lost it sends `rf` after 1 s.
  - `drop is not departure`: a seated guest's socket drops and resumes; same index, same `seatGen`, no prompt.
  - `no choice, approval off` (d162): a joiner with no real choice is admitted at the next tick boundary with no owner prompt, in the same order as a tap (departures, then admissions); a failed guard or `admit` keeps it pending and the host tries again at the next boundary; the owner dropping before `committed` leaves it pending and the new host admits it again; with a free choice (a test game that reports one) it waits for the owner's pick.
  - `no choice, approval on` (d125, d140): the prompt is plain "Let in" / "Refuse"; no auto let-in happens; "Refuse" kicks.
  - `late joiner's day samples`: a late joiner's `from` (the minute they joined) is right in the day samples.
- `@games/relay-core`, `@games/protocol`, `@games/net`, `apps/relay`: the owner-deadline, lock and socket tests above, plus validator tests for every new field (wrong types refused, absent fields unchanged).
- Mine or Die: the required "kill the host" test of `games/README.md` is replaced by the owner-away tests above (document this in `games/README.md`, "Required tests").

## Docs this slice updates

`docs/architecture.md` (the owner can be fixed: creator binding, owner deadline; joining a game in progress: the `lateJoin` lock policy), `docs/realtime-contract.md` (the owner state and `ready` mark, the seat lifecycle, `seatGen` and `sg`), `games/README.md` (the opt-ins and the pinned-host test variant), `docs/limitations.md` ("Late joiners"), `docs/game-catalog.md` (rows "Host pinned to the owner" and "A seat added after the round has started" become `v1`).

## Done when

- The tests pass, plus the full check in [README.md](README.md).
- Boxed In, Ohno! and tic-tac-toe behave exactly as before.
- The core changes are in: relay-core (creator binding, owner state machine, `lateJoin` lock, snapshot fields), protocol (the optional fields and the `owner` message), net (parse, forward, `owner` event), game (the commit's `owner` mark), realtime (`ready` gate, `ownerBack`, loading heartbeat, load failure screen, seat lifecycle, `seatGen`, `sg`), each with its tests, and the lead has recorded them as a decision (d113).
- The relay is deployed before the site (Version fences).
- Open design findings (end of this file): all entries closed and independently reviewed.

## Demo D3 script

1. A 60 s video of two phones side by side: the owner locks the phone, the guest sees the countdown; the owner comes back, play goes on. The owner closes the tab, the countdown runs out, the guest is told.
2. A third device joins in the middle of a day; then the same with approval on.
3. The preview link.

## Defaults

- No timeout on a pending joiner.
- Guests' controls are ignored while the owner is away; their picture freezes.
- The countdown shows minutes and seconds, counts to the relay's owner `deadline` and uses `serverNow()`.
- The countdown stops when the owner's visible page is back as host (`ownerBack`, d150); no timer runs while it loads. A drop or hide during the load starts a fresh full wait.
- The loading heartbeat repeats every 2,000 ms.
- When the owner's wait setting changes during a countdown, the running countdown keeps its old length.

## Open design findings (resolve in this slice's design pass, before coding)

From the third build-readiness review. Line numbers are from the review and may have moved. Each entry is closed only with a `createTable` / `createRealtimeTable` reproduction first, then a fix, then an independent review.

### R3-B2 · BLOCKER

- **Defect:** The fixed-owner deadline lacks complete phase and expiry rules. Results have neither the lobby nor the running-round ready commit, the turn-based opt-in is promised without a creator-only option to send for that mode, and the existing 30-minute empty TTL can delete a room before a valid 60-minute owner deadline.
- **Evidence:** `docs/mine-or-die/specs/2a-owner-leads.md:17`, `:19`, `:24`, `:27`, `:80`, `:109`, `docs/mine-or-die/specs/2b-save-resume.md:170`, `packages/game/src/session.ts:372`, `packages/relay-core/src/hub.ts:144`, `:301`, `:800`.
- **Smallest fix:** Specify which opt-in sends the relay option and what confirmed ready checkpoint clears the wait in results and for turn-based games. Give the fixed-owner deadline precedence over empty-room expiry in both live and restored rooms. Keep the watchdog disabled during the wait as 2A specifies, including 2B holding commits. Test visible results recovery, a fixed-owner turn room, and a long wait across the old TTL and relay restart.
- **Note:** d150 (countdown stops when the owner's connection is back) was folded in after the review and covers only the countdown end, not these gaps. May be partly resolved by d150, confirm in the design pass.

### R3-M1 · MAJOR

- **Defect:** A joiner can already be seated when the spec sends them back to the pending prompt. The relay stores the head before it acknowledges it to the host, so losing that acknowledgement after storage leaves the new seat in the takeover checkpoint, even when no guest full was sent.
- **Evidence:** `docs/mine-or-die/specs/2a-owner-leads.md:41`, `:49`, `:50`, `:180`, `docs/mine-or-die/specs/2b-save-resume.md:286`, `packages/relay-core/src/hub.ts:722`, `packages/realtime/src/session.ts:310`, `:393`, `:650`.
- **Smallest fix:** Derive pending from the authoritative checkpoint. Test loss before storage and loss after storage but before confirmation separately. For the second case, send a confirmed-generation full without a second pick. Allow a pending client to bootstrap membership from that authenticated full, and gate every gameplay audience and input route on that generation.
