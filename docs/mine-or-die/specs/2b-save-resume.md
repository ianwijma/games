# Slice 2B: save and resume

Step 2, second slice. Core and game. Ends at demo D4. Needs [2a-owner-leads.md](2a-owner-leads.md).

## Goal

A world lives on beyond its room: the owner's device saves it (d17, d18), lists it, continues it with any group (d19), exports and imports it (d27, d28). Returning players get their characters back, decided by the owner (d123).

## Before code

No gate.

## Scope

### Device id (d123): `@games/react` or `apps/web`

- On the first site load, create a random UUID v4 and keep it in `localStorage` under `games:device`. One id per browser, shared by every game. No login.
- Send it as `meta: { device }` on `create` and `join` (`JoinOptions.meta`, `packages/protocol/src/index.ts:82-86`; the relay stores it in the peer info, `packages/relay-core/src/hub.ts:843`). No protocol change.

### Save envelope: `@games/game` (pure, no browser APIs)

```ts
interface SaveEnvelope {
  format: 1; // envelope version
  gameId: string;
  worldId: string; // random UUID, made at world creation
  name: string; // world name, editable by the owner
  gameVersion: number; // the definition's version at save time
  generatorVersion?: number; // for games with a seeded generator
  createdAt: number;
  savedAt: number; // ms
  kind: "dayEnd" | "leave" | "background" | "release" | "linkLost";
  ended: boolean; // d31
  revision: number; // per world, +1 for every capture; see "Write order"
  run: { rng: number; tick: number; round: number; acts: Record<string, ActionRecord> }; // runtime-owned
  meta: { day: number; money: number; players: { id: string; name: string; device?: string }[] };
  data: Json; // the game's own save
  kept?: Record<string, Json>; // the owner page's host store at the capture (1B "Host store (core)", d170); absent for games that never keep
}
```

- A definition opt-in `saves: { toSave(state): Json; fromSave(data, ctx): State; migrate?(data, fromVersion): Json; rejoin?(saved: State, current: State, ctx): { state: State; refused: PlayerId[] } }`. `rejoin` is pure and deterministic; it maps the current room's seats onto a saved world (same-room recovery, Install step 2). `refused` lists the seats it could not seat; the runtime leaves them out of the restored round. `migrate` runs for every older `gameVersion` (d22). If it throws, the save is "incompatible with this game version". A save from a newer version is refused: "This world was saved by a newer version" (d23).
- `@games/realtime`: `setup` can start from a save (`setup({..., save})`), which calls `fromSave`. The runtime owns `run`: it copies `RoundState.rng`, `tick`, `round` and `acts` (`packages/realtime/src/types.ts:57-87`) into the envelope and puts `rng` and `tick` back on load, so `ctx.random` continues the same sequence (`packages/realtime/src/simulation.ts:480-495`). `round` and `acts` serve only same-room recovery (action settling, below). The store refuses an envelope whose `run` is not complete: `rng` a uint32, `tick` and `round` non-negative integers, `acts` a record of `{ n: integer >= 1, ok: boolean, error?: string }`. `toSave` must hold everything the game keeps outside `rng`: the clock (day time left, phase timers) and every ongoing job (mine progress, crafts, belt fill). A test fails when a field of the step 1 state is missing from `toSave`.

### Save store: `@games/react` (d114, d115)

- IndexedDB database `games-saves`, store `saves`, key `[gameId, worldId]`, indexes `gameId` and `[gameId, savedAt]`. The row is the envelope's columns plus `sizeBytes` and `data` as one gzipped blob (`CompressionStream("gzip")`).
- Any number of worlds per device; each keeps only its latest save (d35, d115). Ended worlds can be deleted.
- On the first save, call `navigator.storage.persist()` (d120).
- **One writer per world: writer generation.** A second store `claims`, key `[gameId, worldId]`, value `{ gen: number }`. Only a page holding the newest `gen` of a world may write it. Per-page revision counters alone are not enough: two tabs of one world can reach the same `revision`. An import never shares a key with a stored world (d151, "Import is always a copy").
  - **Claim.** One `readwrite` transaction over `saves` and `claims`: read `gen` (0 when absent) and the row, put `gen + 1`, return the new `gen` and the row's `revision` (0 when absent). A page claims when it opens a world: New world, Continue, Import (on its new key), and the load of same-room recovery. A claim fences every older writer of that world at once.
  - **Web Lock, for the visible check.** The page also holds `navigator.locks` lock `games-world:<gameId>:<worldId>` from its claim until it leaves, its room is gone, or it is fenced. Continue asks with `ifAvailable: true`; when another tab holds it, it is refused: "This world is open in another tab." Same-room recovery asks with `steal: true`: a reload's old document is gone, and an old tab of the same seat has lost its socket to the new one. Without `navigator.locks` the check is skipped; the generation still keeps the data safe.
- **Write order.** A capture is taken inside one tick: the runtime clones the round (state, `run`, `meta`) and takes the next `revision` of this writer (claim's `revision` + 1, + 2, ...). Compression and the write run after, on the clone. One queue per world holds the running write and at most one pending capture; a newer capture replaces the pending one. The write is one `readwrite` transaction over `saves` and `claims`:

  | Stored state                                   | Result                                                                                                                                                                                                                              |
  | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `claims.gen` is not this writer's `gen`        | **Fenced.** Nothing is put. The writer stops: queue emptied, lock released, no more captures. The owner sees "This world is now saved in another tab. This tab no longer saves." with "Export backup".                              |
  | Row `ended`                                    | **Final.** Nothing is put, no error. An ended row never changes.                                                                                                                                                                    |
  | Row `revision` >= the new one                  | **Stale.** Nothing is put, no error (a capture of this writer that a newer one overtook).                                                                                                                                           |
  | Otherwise (also: no row yet)                   | **Written.** The row is put; the owner may now be told the save worked.                                                                                                                                                             |
  | The transaction aborts or the quota refuses it | **Failed.** The old row stays. The same capture is retried once after 1 s; if that fails too, the owner gets a save error with "Retry" and "Export backup" (every platform, not only iOS; d120). "Retry" writes the newest capture. |

- **Validate before replacing.** Before the transaction the store checks the envelope (`format`, ids, `run` as above, `sizeBytes`) and runs `migrate` and `fromSave` on a copy of `data`. A failure keeps the old row and shows the save error. The owner is not told a save worked until the transaction completes.
- **Ended mark.** When the write of an `ended: true` capture ends as Failed, the store runs a small transaction `markEnded`: with the same `gen` check it puts the stored row back with `ended: true` and nothing else changed, so the row does not grow. Then the world is final even if the last day's data is missing (d31). Only when this fails too does the old row stay open; the save error shows as above.
- Export: a download named `<world name>.mod.json.gz` holding the envelope. Import: check `gameId`, version (newer is refused), migrate and validate as above. Whoever imports it is the owner (d28).
- **Import is always a copy (d151).** An import never writes over a row: every import gets a new `worldId`, so a world the device already has is kept next to it. One path, in this order:
  1. Read, check and validate the file as above. A failure stores nothing.
  2. Set `worldId` to a new `crypto.randomUUID()`. Name, `savedAt`, `meta` and `data` stay as in the file. `revision` becomes 1.
  3. Claim the new key (`gen` 0 → 1, `revision` 0) and take its Web Lock; both are always free, since no one else knows the id.
  4. Write as "Write order": no row, so the result is Written, or Failed (the save error with "Retry"; nothing else on the device changed). It cannot be Fenced or Stale.
  5. Open a room from the new row as Continue does. Step 3's claim is the page's claim; there is no second one.
  - The original row, its `claims.gen` and its lock are never touched: a tab that plays the original is not fenced, and its queued capture is written to the original. Importing the same file twice gives two copies.
- Tests use `fake-indexeddb` as a dev dependency of `@games/react` (exact version, `scripts/check-versions.mjs`).

### Entry screen (d122): `@games/react`

- For a game module that declares saves, the shared entry screen offers "New world", "Continue" and "Import file" before any room exists.
- New world: the world settings slip (locked ones d33 and d130), then a room is created.
- Continue: a list of the device's worlds for this game: name, day, money, last saved, size (d86). Ended worlds are marked and can only be deleted. Pick one, a room opens from it (d54).
- On iPhone Safari outside a Home Screen app, one line: "Add this site to your Home Screen to keep your worlds safe." (d120)
- **Save size in the lobby (d86).** Not in `Config`: `@config` is owner-editable and lobby-only (`packages/game/src/engine.ts:210-215`), and a config change during play makes no view (`viewKey`, `packages/game/src/session.ts:379`). Instead, room metadata. Core, `@games/game` (d113, opt-in, backward compatible, no protocol change):
  - The session state gets an optional `roomMeta: Json` (at most 1 KB). It is in the checkpoint and in every view as `v.roomMeta` (`viewMessage`, `packages/game/src/engine.ts:353-375`). Never set, the key is absent, so other games' views and commits do not change.
  - Only the host writes it, through `session.setRoomMeta(meta)`. Only the owner's page may call it (the owner is always the host, 2A). There is no action for it, so no guest and no config edit can change it. Start, end and back to lobby keep it.
  - In the lobby and on the results screen the call makes a session commit. While playing, it goes into the host state and rides in the next driver commit (`driverCommit`, `packages/game/src/session.ts:438-466`). `viewKey` includes `roomMeta`, so either way every peer gets one shared view.
  - Called while this page is not host (reconnecting): the page keeps the newest value and sets it when it is host again (`initHost`). If the room is gone, the value is dropped; the next room sets it at creation.
  - Mine or Die publishes `{ saveBytes: number | null }`. Room creation sets it: the store row's `sizeBytes` for Continue and a move to a new version, `null` for a new world. After that only a completed write of the save writer sets it, to that row's `sizeBytes`. A failed, refused or stale-dropped write changes nothing. `null` shows as unavailable, never as 0. The 2C desktop hint reads the same field.

### When the owner's device saves (d46, d55, d69, d117 to d119)

| Trigger                             | What                                                                                                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Day end                             | A full save when the day-end sequence starts (d46).                                                                                                                |
| Owner leaves on purpose             | Capture, write, then the room closes (d55, d48). Also "Save and leave" in the owner menu. See "Final capture".                                                     |
| Owner's page goes to the background | Capture and pause in the same tick, then write; the countdown runs as in 2A (d69, d117).                                                                           |
| Known update                        | The relay's `drain` with a time (play goes on), or the teardown capture on a final `bye` with `why: "update"`, also with no drain seen. Kind `release`. See below. |
| First link loss                     | The teardown capture on the first non-`connected` status: kind `linkLost`, or `release` when a drain time is known. Silent. Covers an unannounced restart (d119).  |
| Game over                           | The day end that misses the quota (phase "over", 1B) is the final save: `ended: true` (d31), written at once. See "Final capture".                                 |

Every row captures first and writes after (see "Write order"). While a write is pending, gameplay is already frozen at the captured tick, except for day end, where the sequence is a pause by itself. A capture taken while another write runs gets the next revision of the same writer and wins; a capture of another writer (second tab) is fenced by the generation, never by the revision.

- **Final capture (Leave, Finish).** Today `leave` ends the worker at once (`disposeLive`, `packages/game/src/session.ts:959-963`), and `finish` ends the round through `over` (`packages/realtime/src/session.ts:560-563`). So the shell fences both on the write, in this order:

  | #   | Step                                                                                                                                                                                                                                                               |
  | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | 1   | Game over: the day end with `earned < quota` takes its capture with `ended: true` in the tick that enters "over". The world is lost from that tick, so the final row needs no later tap.                                                                           |
  | 2   | Leave in phase "day" or "shift": the shell asks the runtime for a capture (`handle.capture()`, worker pauses at the next tick boundary and posts the round). The worker is not ended yet. In "over" step 1 already holds the final capture: no new one.            |
  | 3   | The owner's "Leave" or "Back to lobby" (`finish`) shows "Saving…" and waits until the queue of this world has settled: Written, Final, Stale, or Failed after the automatic retry and `markEnded`. No relay wait: the paused worker applies and sends none.        |
  | 4   | Written, Final or Stale: the shell calls `leaveConfirmed` (2A `owner-left`) or sends `finish`. Only then is the worker ended.                                                                                                                                      |
  | 5   | Failed: the leave save error shows with "Retry", "Export backup" and "Leave without saving" (d152); see "Leave save failed" below. "Back to lobby" stays possible: the row is ended through `markEnded`, or the error says the world is still open on this device. |
  | 6   | Fenced: nothing to wait for; this tab no longer owns the world's save. Leave goes on at once.                                                                                                                                                                      |
  - The link drops during step 3: the write is local and goes on. `leaveConfirmed` then fails as today, and the relay closes the room at the owner deadline (2A). The row is already final.
  - The page dies during step 1 to 3: the row is the last completed save (d55). If that is a day before the failed one, the world can be continued from there; this is the crash loss of d55.
  - Two taps: step 3 shares the pending wait; one `leave`, one `finish`.

- **Leave save failed (d152).** The worker stays paused at the Leave's capture `C`; nothing is ended and nothing is sent to the relay. The owner's choices:

  | Choice               | What                                                                                                                                                                                                                 |
  | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Retry                | Write `C` again (its revision; with `ended: true` also `markEnded` after a failure), one attempt, no automatic retry, and back to step 3. Written, Final or Stale: step 4. Failed: this error again. Fenced: step 6. |
  | Export backup        | Download `C` as an export file (the envelope of `C`, not the stored row). The row does not change. The error stays, so the owner still picks Retry or Leave without saving.                                          |
  | Leave without saving | Step 4 without a write: `leaveConfirmed`. The row stays the last completed save (d55); progress since then is lost. The queue of this world is emptied so no later retry writes `C`.                                 |
  - The link drops while the error shows: the relay counts the owner away (2A); the teardown capture is skipped, because `C` is at the same tick (Teardown capture, step 4). All three choices still work: the write and the export are local; `leaveConfirmed` fails as today and the room closes at the owner deadline.
  - The room closes while the error shows (deadline, `owner-gone`): the error stays; Retry and Export backup still work on `C`; Leave without saving goes to the entry screen.
  - Two taps on one choice: the first runs; the error is gone until it settles.

- **Release, restart and link loss (d119).** A relay restart without `STATE_FILE` sends no `drain`, and a lost socket is often only a hiccup (`packages/net/src/client.ts:340-378`). A late notice is normal: the owner may first hear of an update from the final `bye` (`packages/net/src/client.ts:395-407`). Today the first non-`connected` status stops the host run and terminates its worker (`packages/realtime/src/session.ts:927-928`, `:866-867`, `:363-371`), and `closed` disposes the driver (`packages/game/src/session.ts:793-803`). So the capture must come before that teardown. The `drain` event of `@games/net` is exposed to the shell as a hook (small, backward compatible, d113). Step 1 runs have no save (d96): if their old relay disappears they cannot move. Known and accepted until 2B ships.

**Teardown capture.** Core, `@games/realtime` (d113, active only when the definition has `saves`, backward compatible). The worker is asked, not the last commit, because 2C commits only a head.

1. `status()` gets a non-`connected` status, or `dispose()` runs, and this page has a run (`run !== null`: only the host has one, so only the owner here). The runtime detaches the run from the session (`off()`, as `stopRun` does) but does not terminate the worker yet. It asks for the same capture as `handle.capture()` ("Final capture", step 2).
2. The worker pauses at the next tick boundary and posts a copy of the round (game, `rng`, `tick`). The runtime hands it to the save writer: kind `release` when a drain time is known (`client.drainAt`) or the close says `why: "update"` or `outdated`, else `linkLost`. Then the run stops as today (`stopRun`; from 2C the worker is kept, as 2C says).
3. No answer within 1 s (the worker crashed or hangs): terminate the worker, no capture. The stored row stays as it was.
   In the "holding" state of same-room recovery there is no run, so nothing is captured: nothing has moved since the load.
4. One capture per loss. `reconnecting` followed by `closed` finds no run the second time, so it captures nothing more. A capture at the same tick as the last capture of this world is skipped: a flapping link writes nothing new, and the `closed` after a Leave whose worker is still paused at its capture adds nothing. A capture after the `ended` row is dropped as Final.
5. The save writer lives in the shell, not in the driver, so the write goes on after `dispose()`.
6. Owner back as host in the same page while that write runs: nothing waits for it. Same-room recovery loads once per page, so a re-election does not read the store; the run goes on as that section says. The next capture of this writer gets a higher revision and wins. A reload kills the page and its write: the new page loads the last completed row (the crash loss of d55).

**Owner page states.** Guests are unchanged (see Defaults).

| State          | Event                                                         | Next           | Action                                                                               |
| -------------- | ------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------ |
| Playing        | `drain` with a time (also from `welcome.drainAt`)             | Notice         | `handle.capture({ pause: false })`, kind `release`: play goes on. Show the offer.    |
| Notice         | `drain` with another time                                     | Notice         | Update the countdown only. No capture.                                               |
| Notice         | `drain` with `at: null` (called off)                          | Playing        | Hide the offer. The `release` row stays: it is only a newer save.                    |
| Playing        | status `reconnecting`                                         | Reconnecting   | Teardown capture, kind `linkLost`. Nothing shown beyond today's reconnect screen.    |
| Notice         | status `reconnecting`                                         | Reconnecting   | Teardown capture, kind `release`. The offer stays.                                   |
| Reconnecting   | status `connected`                                            | Playing/Notice | Nothing offered (Notice when a drain time is known). The wait ends as said below.    |
| Playing/Notice | `closed` with `why: "update"`, also with no drain seen        | Gone           | Teardown capture, kind `release`. Show the offer.                                    |
| Reconnecting   | `closed` with `resume-failed`, `outdated` or `room-not-found` | Gone           | No run left, no capture (step 4). Show the offer.                                    |
| Notice/Gone    | Owner taps "Continue in new version"                          | Moving         | The move, below.                                                                     |
| Any in a room  | Owner menu "New room from last save"                          | Moving         | The move, below.                                                                     |
| Moving         | `drain` with `at: null`                                       | Moving         | The owner chose: the move goes on. Step 6 decides by `/version.json` where it lands. |

Back to connected, the page is host again. When visible it sends `ownerBack` at once and the countdown stops (d150; 2A, "Owner back"); guests see the owner loading. Play goes on at its first commit marked `owner: "ready"` (2A, "Owner ready"): before install that is `R` ("Same-room recovery", Install step 5); after it, the run's first commit (from 2C the rebind commit, 2C "World lifetime").

The drain capture is the one capture that does not freeze play (`pause: false` copies the round at a tick boundary and lets the worker run on): the old relay keeps the room for up to an hour, and later progress is caught by the teardown capture on the final `bye`.

**The move.** In this order:

1. Stop play if the run is live: the teardown capture (kind `release`), as if the link were lost.
2. Wait until the save writer's queue for this world has settled (as "Final capture", step 3). A capture that arrives meanwhile (day end, background) is waited for too. Written, Final or Stale: go on. Failed: the save error shows (Retry, Export backup), the move stops and the offer stays. Fenced: the move stops; another tab owns the world's save.
3. Close the old room if it is reachable: when `connected`, `leaveConfirmed()` (`packages/net/src/client.ts:216-250`); for a fixed owner the relay then closes the room for everyone (2A). When not connected, or it rejects (link lost, 8 s timeout): skip. The room ends at the owner deadline or the drain end.
4. Write the handoff `sessionStorage["games:move:<gameId>"] = { worldId, from, at }` (`from` is this site's version). sessionStorage survives every reload of this tab, the fallback's network reload too, and no other tab reads it. It is written before step 5, so a reload by the updater after that still carries the world.
5. Forget the old room: stop the room mark (removes `games:active:<gameId>`, `packages/react/src/room-mark.ts:12`), clear `games:last:<gameId>` and the seat token.
6. Call `moveSite()`: a new optional `GameShell` prop that `apps/web/app/[game]/GameClient.tsx` passes from `apps/web/src/updater.ts`. Without it the shell reloads as today. It returns:
   - `current`: `/version.json` says this build is the newest, or cannot be read. No reload. The shell opens the new room from the world on this build at once, as Continue does (claim included). This is the restart with no release.
   - `blocked`: a newer site exists, but another tab of this browser has a live room mark, so the pin must stay for it (`docs/limitations.md`, "The pin is per browser"). No reload. The entry screen shows the world on top and "Still the old version". The handoff is deleted.
   - `switch`: the updater removes the pin and runs its activation path (`switchTo`, `apps/web/src/updater.ts:275-343`): reload under the new worker, activate the waiting one, or unregister and reload from the network. Every branch reloads.
7. On every load the shell reads the handoff. Unreadable, for another game, or older than 10 minutes: delete it and go on as normal. Site version differs from `from`: open a new room from `worldId` (it starts on the "Go on" slip). Same version: the entry screen with the world on top and "Still the old version", handoff deleted. The handoff is deleted in the same task in which `create` resolves, so a reload before that (an even newer site) repeats this step instead of losing the world. A room created but never joined expires on the relay.
8. `create` refused with `draining` (this build's relay is the old one): the existing "A new version is out" screen (`packages/react/src/Entry.tsx:22`). Its Reload calls `moveSite()` and keeps the handoff.

**Site side** (`apps/web/src/updater.ts`, small and backward compatible):

- `moveSite()` reads `/version.json`, then a pure `movePlan({ mine, latest, otherRoom })` returns `current`, `blocked` or `switch`. `otherRoom` is `hasRoom(now)` (`:149-160`) read after step 5 removed this tab's mark.
- On `switch` it waits for a running `check()` (`busy`, `:354`), so two switches never overlap, then `removePin()` and `switchTo()`. `switchTo` remembers the version in `games:site-reloaded`, so the load check after the reload does not loop (`:389`).
- No controlling service worker: `location.reload()`. The network gives the newest site.

**Other owner-page rules.**

- **Same-room recovery (d118).** On the owner's page only, the room mark (`packages/react/src/room-mark.ts`) also stores the `worldId`; a guest's mark never has one. The owner's newest save is the source of truth for the world; the relay's checkpoint is the source of truth for the room: round id, seats, roster, pending joiners, `batch` and `acts`. Core, opt-in and backward compatible (d113): an option `restore` on the real-time session, which the shell passes only for a game with `saves` and a room mark holding a `worldId`.
  - **Why the current code is not enough.** On takeover the session commits the checkpoint at once (`initHost` → `reconcileAndCommit({ takeover: true })`, `packages/game/src/session.ts:330-376`), and the live driver starts the run from it in the same call (`live.host` → `startRun`, `packages/realtime/src/session.ts:881-898`). A visible-again tab also restarts from the checkpoint (`:849-862`). Guests' actions settle against `acts` (`packages/realtime/src/actions.ts:67-101`): an action the checkpoint holds but the save does not would count as accepted while its effect is gone.
  - **Core work** (this slice's scope; tests below): `@games/game`: an optional `LiveDriver.holding?(): boolean`; while true, `reconcileAndCommit({ takeover: true })` commits the reconciled session state with the unchanged checkpoint, with no `owner` mark while the page is visible and `owner: "away"` while hidden (2A, "Owner ready"), and does not call `live.save()`. `@games/realtime`: the `restore` option, the states below, the install, and `handle.capture()` for "Final capture". Without `restore` nothing changes.
  - **Load (once per page).** At page load, before the room is joined, the shell starts one `load`: steal the world's lock, claim a new writer `gen` (see "Save store"), read and validate the row. It settles as `save` (envelope), `missing` (no row) or `invalid` (validation failed or the read threw). The promise is kept for the page's life; every later term reuses it, so a re-election never loads twice.
  - **States of the owner's driver** (`R` is the restored round, `T` the term and epoch at `live.host`):

    | State   | Event                                                              | Guard                                                                  | Next    | Action                                                                                                                                                                                                                                                                                                                            |
    | ------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
    | idle    | `live.host`, phase "playing", `restore` set                        | this page has not installed yet                                        | holding | Remember `T` and `play.round`. No `startRun`. A visible page has already sent `ownerBack` (2A, "Owner back"), so the relay is in Loading and the countdown has stopped (d150). `holding()` returns true, so the session's takeover commit carries the checkpoint unchanged and no mark (`away` when hidden): not a playable head. |
    | holding | every 2,000 ms                                                     | still host on `T`                                                      | holding | Repeat the same holding commit (no mark; `away` when hidden). This is 2A's loading heartbeat: it re-arms the relay watchdog in Loading (`WATCHDOG_MS` 3,000, `hub.ts:117`, `:740`), so a slow load keeps the host role.                                                                                                           |
    | holding | guest controls, action, `requestFull`                              | –                                                                      | holding | Dropped: there is no run (`packages/realtime/src/session.ts:575-577`, `:601-603`, `:621-640`). Guests keep their pending action and ask again after the restore full.                                                                                                                                                             |
    | holding | visible again (`:849-862`)                                         | –                                                                      | holding | Send `ownerBack` when the relay's `deadline` runs (2A); the next holding commit carries no mark. No run starts from the checkpoint: the visibility restart is off while holding.                                                                                                                                                  |
    | holding | hidden                                                             | –                                                                      | holding | The next holding commit carries `away`: the relay leaves Loading for a fresh wait (2A).                                                                                                                                                                                                                                           |
    | holding | `status` not connected, new `live.host`, `phase` change, `dispose` | –                                                                      | idle    | `resetHostTerm`, stop the holding timer. The load goes on; the next `live.host` in "playing" enters holding again on the new `T`.                                                                                                                                                                                                 |
    | holding | `load` settles `save`                                              | still host, term and epoch equal `T`, phase "playing", round unchanged | running | **Install**, below, in one synchronous step.                                                                                                                                                                                                                                                                                      |
    | holding | `load` settles `missing` or `invalid`                              | same guard; the game has no `world` (2B)                               | running | Install from `play` as today: the checkpoint holds the whole world. The next save replaces the bad row.                                                                                                                                                                                                                           |
    | holding | `load` settles `missing` or `invalid`                              | same guard; the game has `world` (2C)                                  | closed  | No fallback: the checkpoint has only the head. See 2C, "Missing save after a reload".                                                                                                                                                                                                                                             |
    | holding | `load` settles, guard false                                        | –                                                                      | (as is) | Ignore the result. The kept promise serves the next term.                                                                                                                                                                                                                                                                         |
    | holding | Install throws                                                     | –                                                                      | holding | Nothing is committed. 2A's load error ("The world could not be loaded.", Retry, Leave). Holding commits go on, so the room stays in Loading. Retry runs Install again under the same guard; Leave is the owner's `leave` (no capture: nothing moved since the load).                                                              |
    | holding | relay `bye` (deadline, `owner-gone`)                               | –                                                                      | closed  | Only after a drop or hide restarted the countdown (Loading has no deadline). 2A's "Everyone left while you were away". The row on the device is untouched.                                                                                                                                                                        |
    | running | (normal play)                                                      | –                                                                      | –       | As today. The page has installed: later re-elections take over as without `restore` (2C keeps the worker; before 2C the checkpoint is at least as new as `R`).                                                                                                                                                                    |

  - **Install** (no `await` between the steps, so no message, timer or status change can run in between):
    1. Build `R`. From the save: `game` (through `migrate` and `fromSave`), `rng`, `tick`. From `play`: `round`, `seats`, `seatGen` (2A, "Seat lifecycle"; kept, so every guest's installed `seatGen` and its snapshots' `sg` still match; + 1 only when step 2 leaves a seat out) and `batch` (kept, so wire numbers only go up and guests never drop the new full).
    2. Characters: `{ state, refused } = saves.rejoin(saved, play.game, ctx)`; `R.game = state` (Mine or Die rules under "Game: Mine or Die"). When `refused` is not empty, those seats leave `R.seats` and `R.seatGen` is `play.seatGen` + 1: they are pending again (2A, derived), with no `playerGone`.
    3. Settle actions. For each player `p` in `play.acts`: when the save's `run.round` equals `play.round` and its `run.acts[p].n` equals `play.acts[p].n`, keep the record (its effect is in the save). Otherwise put `{ n: play.acts[p].n, ok: false, error: "The world went back to the last save." }`. A guest's outstanding action with that `n` then settles once as refused (`adopt`, `actions.ts:90-99`) and is never applied twice; one with a higher `n` is retried and applied once to `R`. Earlier actions of the lost stretch go with the world rollback.
    4. Clear the owner's own queued controls and actions (outcome `cancelled`).
    5. Commit `R` through the takeover path, marked `owner: "ready"` when the page is visible (2A, "Owner ready": host in `T`, visible, a playable head). The relay stores it as **the first accepted playable head** and ends Loading (or a running countdown). This is where d147's automatic resume happens. A page that is hidden at this step marks `R` `owner: "away"` instead; a fresh countdown runs and stops when the page is visible again (`ownerBack`); play goes on at its next commit (2A, "Owner in the background").
    6. `startRun(R, true)`. The worker's first full goes to every connected seat in `R.seats` with `restore: true` (`packages/realtime/src/session.ts:475-488`), before any snapshot: one socket, so the relay keeps the order. It clears each guest's chunk cache and held state (`:650-662`). A guest that reconnects later gets the same restored full through `requestFull`.
  - **Message loss and duplicates.** The holding commits and `R`'s commit are relay commits; a lost one is a lost socket, which is the `status` row. A duplicate restore full installs the same state twice (`replica.install`), harmless. A guest's duplicate action retry finds its settled record.
  - **Relay restart.** With `STATE_FILE` the room comes back with the last commit: a holding commit (still the old checkpoint) or `R`. The relay restores a Loading room as Waiting with a fresh wait (2A). The owner reconnects, is host again, sends `ownerBack` (Loading again), and holding repeats with the kept load, or the run goes on from `R`. Without `STATE_FILE` the room is gone (`room-not-found`), see "Release, restart and link loss".
  - **Pending joiners and seats.** `restore` changes no seat. Pending joiners stay pending (2A); the owner sees their prompt again once running. A seat that left during holding is departed: `startRun` posts it as `missing` (`:440-453`) and the worker removes it at the run's first tick (2A, "Seat lifecycle", takeover row: `playerGone`, `seatGen` + 1).
  - This is not the "Go on" screen of a new room (below). The same room keeps its seats and characters. Play goes on by itself (d147, completes d118) at step 5; there is no "Go on" tap and no waiting slip. Only a world resumed from the entry screen (a new room) keeps its "Go on" slip. An `ended` row restored in phase "over" lands on the report with only "Back to lobby".
- **Unsaved-changes warning (d118).** While a world runs on the owner's device, the page sets a `beforeunload` handler. This is best effort: browsers may skip it and show their own text. The background save is the real protection.
- **Export backup on iPhone (d120).** On iOS the day-end final screen shows an "Export backup" button for the owner.

### Characters (d19, d20, d36, d123)

- A saved world holds characters: `{ id, name, inv, x, y, lastDevice }`. A seat plays one character.
- When someone joins (in the lobby or in a running world), the owner gets a prompt: "(Name) joined. Last time this device played (character)." Buttons: play as that character, pick another unassigned one, create a new one. Without a match: pick one or create a new one.
- **No choice, no prompt (d162).** "Free" means a saved character that no seat plays. When there is none (a new world, or all are taken), the joiner gets a new character automatically and the owner is not asked which one. The prompt appears only when there is a real choice: at least one free character. With "owner approves joiners" off (default) the host issues the let-in itself, in the same tick-boundary admission as a pick (2A "Admission"), with the new character; the joiner waits on the pending screen only until the next admission step. With approval on (d125, d140) nothing changes for the yes/no step: the owner still sees "Let in" and "Refuse" (no character buttons), and "Let in" admits with the new character. If only the new record does not fit the world (d143), the let-in is refused with "The world is full for this version." as below. In the lobby the same rule gives a seat its new character at once. Narrows d123 and d140.
- **The joiner meanwhile (d140).** Someone who joins a running world waits on a "Waiting for the owner" screen until the owner has picked their character (or, with no free character, until the next admission step, d162); only then is the seat enlisted and does it get full, snapshot and area data. Pending, admission and departure follow 2A "Seat lifecycle": the pick is the let-in, so the character is attached in the same worker step that appends the seat and runs `playerJoined`, and the joiner gets data only after the relay's `committed` for that head. A seated player who leaves (not a socket drop) keeps its character in the world as an unassigned one (d36). This holds with "owner approves joiners" off as well. With approval on, the owner's prompt also has "Refuse", which kicks the joiner. No timeout. In the lobby, a seat without a character cannot start.
- An unassigned character's items stay in the save, out of reach (d36). The owner can reassign a character at any time from a players sheet in the owner menu.

### Game: Mine or Die

- `toSave` / `fromSave`: everything in the step 1 state (seed, settings, generator version, day, phase, money, earned, quota, prices, chunk deltas, buildings, belt contents, mine progress, day samples, `names`) plus characters. The finished days' reports are not in the state (1B, "Kept reports", d170); the save carries them beside it (below). `gameVersion` is 3 (see "Version fences"), with a test save checked in under `games/mine-or-die/test/saves/`.
- A world saved mid-day and resumed from the entry screen (a new room) starts paused on a waiting slip, and the owner taps "Go on" when everyone is in. A same-room reload (d118) has no slip: play goes on by itself (d147). A world saved at day end resumes on the day-end final screen. The day samples are saved too, so the graphs stay whole.
- **Kept reports in the save (d154, d169, d170).** From 2B on, reports live in the save. Core (`@games/realtime` and the save store, d113, opt-in): the envelope gets an optional `kept: Record<string, Json>`, the owner page's host store (1B, "Host store (core)") at the capture. The worker posts every `keep` before the `save` of any later tick, so when the page takes a capture its store holds exactly the keeps up to the captured tick; it copies the store into the capture then. On every load (Continue, Import, same-room recovery) the page fills its store from `kept` before the run starts. `kept` is outside `data`, so `toSave` and `fromSave` do not change and the world-full limit never counts it; the store validates it as a record of string keys and counts it in `sizeBytes`. Each value is one whole 1B `DayReport`, key `day:<n>`; nothing is thinned or merged, so the save grows by one report a day (at most 4,296 bytes at 4 players). The owner is always the host from 2A on, so a 2B world loses a report only with the page's memory since its last save, and the day-end save (d46) still holds that day in `samples`.
  - **What 2B starts with.** A step 1 run has no save and is never transferred into step 2 (1B, "Release note"), so no step 1 store reaches 2B: a 2B world begins with an empty store and keeps every day from day 1. One case loses days: when same-room recovery finds the save row missing or damaged, it starts from the checkpoint with an empty store (Same-room recovery, `holding` + `missing`/`invalid`). The days ended before that show "Not available" (1B), and the next save holds only the days continued since. The store therefore always holds one unbroken run of days, from its first kept day to the newest; nothing is ever lost from the middle. Test: a missing row at the reload in day 6 gives days 1 to 5 "Not available", day 6 and later open.
  - Test: a save in day 10 has `kept` with days 1 to 9, each equal to the report its `continueDay` kept; loaded, Reports lists days 1 to 9 and each opens. A save in the shift of day 10 holds day 10 in `samples` and days 1 to 9 in `kept`. A save of day 1 mid-day has an empty `kept`. A same-room reload of the owner's page restores the store from the save, so a guest opens day 3 afterwards. 2C moves the reports into the host-only world (2C, "Day report").
- **`rejoin` (same-room recovery).** The save holds the world; the current state (`play`) holds who is in the room. Rules, applied in seat order of `play.seats`, so the result is deterministic:

  | Case                                                                                      | Result                                                                                                                                                                                                                                 |
  | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Seat in `play.seats` plays character `c`, and `c` is in the save                          | Keeps `c`; `c`'s position and items come from the save. Also when the owner reassigned the seat after the save: the current mapping wins.                                                                                              |
  | Seat in `play.seats` plays `c`, and `c` is not in the save (admitted or created after it) | `c` is created as `playerJoined` does (next to the pit, empty inventory, d89), with its id, name and `lastDevice` from `play`. If `worldFull` (1B, d143) refuses it, the seat goes in `refused` (Install step 2) and is pending again. |
  | Character in the save whose seat is not in `play.seats` (left, kicked)                    | Unassigned; its items stay out of reach (d36).                                                                                                                                                                                         |
  | Character in `play` but not in the save, with no seat now                                 | Dropped: it was made after the save and its items belong to the rolled-back stretch.                                                                                                                                                   |
  | Pending joiner (roster only, 2A)                                                          | Not in `play.seats`: untouched, still pending.                                                                                                                                                                                         |
- The world still lives in the real-time state, so the world-full limit of 1B (d143) still applies. 2C removes it.
- Characters count in it. 1B's `bound` (the one formula, 1B "The bound", part 9) counts every saved character, assigned or not, at a full record with the widths of 1B "Widths" (15 full slots, a 24-char position, a 194-byte escaped name, a 36-char `lastDevice`). Every pick for a joiner in a running world is an admission (2A "Admission"; the check is its `admit` step): it reserves one seat footprint, and a new character's record as well. The prompt reads the same check ahead to choose its buttons; the `admit` call at the tick boundary decides. If the footprint alone does not fit, no pick is possible: the joiner stays pending and the owner sees "The world is full for this version." If only the new record does not fit, the prompt offers only the existing unassigned characters, with the same message. Creating a character in the lobby goes through `worldFull` the same way. A save is written only by a build that enforces the limit, so a loaded save is never over it; a test loads the fullest possible one. That test also checks in its save as `games/mine-or-die/test/saves/d4-at-limit.json.gz` (`bound` within 175 bytes of `worldLimitBytes`) for 2C.
- **Units (d148).** `meta.money`, the save `data`, the export file and the Continue list hold the same integer as the world's `money` (1B, "One money unit everywhere"): copied, never scaled or rounded.

### Version fences

2B sets the game `version` to 3 (2A is 2; table in 2A). Characters in State, the new join prompt and the action set change what a client can accept, so a cached version 2 page is refused in a version 3 room. Step 1 never wrote a save, so no save older than version 3 exists; the D4 fixture (`games/mine-or-die/test/saves/`) is the first, with `gameVersion` 3 and `generatorVersion` 1. The envelope `format` stays 1; a change to the envelope itself bumps `format`, not the game.

Tests:

- A cached version 2 page creating, joining or resuming a version 3 room gets `game-mismatch`; the reverse too. A cached step 1 page the same.
- Another game's saves and rooms are untouched: the store holds a `gameId` per row, and Boxed In has no `saves` hook (no change, no migration).
- Matrix, kept in the repo so later slices extend it: every checked-in save (D4 now; 2C's `step2.json.gz`, 3A's and 3B's fixtures later) must load in the current build and in every later one. A table-driven test loads each fixture through `migrate` and `fromSave`, and fails when a new version has no fixture.
- A save with a newer `gameVersion` than the build is refused with the d23 text; a `generatorVersion` the build cannot generate is refused as "incompatible with this game version" and never loaded with other terrain (see 2C, "Version fences").

## Out of scope

Head-only save, streaming, more than 4 players, other map sizes (2C).

## Tests

- Envelope: migrate chain, incompatible, newer-version refusal, ended world cannot be continued.
- Store: put, list by game, latest only per world, delete, size, persist called once (fake-indexeddb).
- Save, load and run on equals a run that never saved (runtime-study.md, risk "Save-resume drift").
- Same-room recovery (`createRealtimeTable`, one test per interleaving; the load is a promise the test settles):
  - `reload mid-day restores and resumes`: guests keep their seats, the run goes on with no "Go on" tap (d147); a world resumed from the entry screen still waits on its slip.
  - `holding commit is not a playable head`: the visible page sends `ownerBack` before its takeover commit; the countdown stops and guests show the owner loading (d150); every holding commit before the load settles carries no mark and the relay stays in Loading; play goes on only at the commit of `R` marked `owner: "ready"` (2A, "Owner ready"). With the page hidden at install, `R` is marked `owner: "away"`, a fresh countdown runs, and play goes on at the first commit after the page is visible.
  - `slow load keeps the host role`: the load settles after 10 minutes (fake clock, longer than the owner wait); holding commits every 2 s, no watchdog removal, no countdown, the room stays open, no run, no full or snapshot to any guest.
  - `install throws`: the load error shows with Retry and Leave; holding commits go on and guests stay in Loading; Retry installs once; Leave closes the room with `owner-left` and the row is unchanged.
  - `hidden while holding`: the next holding commit carries `away` and a fresh countdown starts; visible again sends `ownerBack` and the load result is installed once.
  - `guest input during holding is dropped`: controls, an action and `requestFull` sent while holding change nothing; after install the guest gets the restore full and its action retry is applied once.
  - `visible again while holding`: the page sends `ownerBack`; no run starts from the checkpoint.
  - `action accepted after the save tick`: the checkpoint's `acts[p].n` is newer than the save's; the outstanding action settles once as refused "The world went back to the last save." and its effect is not in `R`; a duplicate retry gets the same verdict; the next action is applied once.
  - `owner's queued controls`: cancelled at install.
  - `second disconnect during load`: status drop, reconnect, new epoch; `R` is installed once, under the new term; the first term's settle is ignored; the load ran once.
  - `deadline passes during load`: the owner drops after `ownerBack` and stays away; a fresh countdown runs and the room closes at it (`owner-gone`), nothing is installed, the row is unchanged.
  - `relay restart with STATE_FILE during holding`: the owner comes back and installs from the kept load.
  - `guest admitted after the saved tick`: keeps its seat and gets a fresh character next to the pit; `worldFull` refusing it puts the seat back to pending.
  - `seat left after the save`: its character is unassigned with its items; a pending joiner stays pending.
  - `save older than the checkpoint`: guests drop their caches, `batch` and wire numbers keep rising.
  - `missing row` and `invalid row` without `world`: install from the checkpoint; the next save replaces the bad row.
  - `reload during the day report`: resumes on the day-end sequence; an `ended` row resumes on the report with only "Back to lobby".
- Each save trigger in the table above fires once.
- Save order: RNG-dependent ticks after a save and load equal a run that never saved. Two writes finish out of order and the newer revision stays. Day end, background and a known update arrive together: one row with the highest revision. A write never replaces an `ended` row. Quota or transaction failure keeps the old row, retries once and shows the save error. An envelope with a missing or bad `run` field is refused and the old row stays. Export and import on a supported iPhone.
- Writers (fake-indexeddb, two store instances on one database):
  - `second tab claims the world`: tab B claims; tab A's next write is Fenced and A shows the message; the row is B's even when A's revision is higher.
  - `equal revisions from two writers`: A and B both write revision 7; only the claim holder's row stays.
  - `import of a world this device has` (d151): the file's `worldId` is stored; the import is written as a new row with a new `worldId` and `revision` 1; the original row, its `gen` and its lock are unchanged; the Continue list shows both.
  - `import while a capture of the original is queued`: the capture is Written to the original row, not Fenced; the import is its own row.
  - `import while another tab plays the original`: no refusal; that tab keeps writing its row.
  - `same file imported twice`: two new rows with two ids.
  - `Continue while another tab holds the lock`: refused with "This world is open in another tab."; same-room recovery steals the lock.
- Final capture:
  - `Leave mid-day`: the worker is not ended before the write settles; the row holds the tick of the Leave.
  - `Finish at once after a failed quota`: the ended capture of the day end is written before `finish` is sent; the row is `ended`.
  - `Leave at once after a failed quota`: no second capture; `leaveConfirmed` waits for the ended write.
  - `ended write fails`: `markEnded` makes the old row ended; both failing shows the save error.
  - `link drops while saving for Leave`: the write completes, the row is final, the room closes at the deadline.
  - `two Leave taps`: one write, one `leave`.
  - `leave save fails, Retry` (d152): both attempts fail; the error offers Retry, Export backup and Leave without saving; the worker is still paused at `C`; Retry succeeds and then `leaveConfirmed` runs.
  - `leave save fails, Export backup`: the file holds `C` (its tick, not the stored row's); the row is unchanged; the error stays.
  - `leave save fails, Leave without saving`: `leaveConfirmed` runs, the row is the last completed save, no later write of `C` happens.
  - `link drops while the leave error shows`: no second capture; Retry still writes `C`; the room closes at the owner deadline.
- Teardown capture (`createRealtimeTable`, store on fake-indexeddb), one test per interleaving:
  - "first link loss mid-day": the capture's tick is at least the last commit's, kind `linkLost`, taken before `stopRun`; the link comes back: nothing offered, play goes on.
  - "flapping link": a second loss at the same tick writes nothing.
  - "worker silent": no answer in 1 s, the worker ends, the stored row is unchanged.
  - "final bye only": `bye` with `why: "update"` and no drain seen: one `release` capture before `dispose`, then the offer.
  - "drain then bye": the drain capture, 10 s of play, then the bye: two writes, the later one is the row.
  - "drain called off": `drain` with a time, then `at: null`: the offer goes, the `release` row stays; a second `drain` captures again.
  - "drain time changed": no second capture.
  - "restart without state": `apps/relay` closed and started without `STATE_FILE`: a `linkLost` row, then `resume-failed`, then the offer. With `STATE_FILE`: the resume works, nothing offered.
  - "leave then closed": a Leave capture, then `closed`: no second write (same tick).
- The move (`@games/react`, fake `moveSite`): tap while connected: the run stops, the queue settles before `leaveConfirmed`, guests get the close; tap while reconnecting: no leave, the move goes on; a day end during step 2 is waited for; a Failed write stops the move and keeps the offer; a Fenced writer stops it; `drain` called off after the tap: the move goes on. Handoff: a newer version opens the room for the same world and deletes the handoff only when `create` resolves; a reload before `create` repeats it; same version shows the world on top with "Still the old version"; `current` opens the room on this build without a reload; `create` refused with `draining` shows the new-version screen and keeps the handoff; an unreadable, stale (over 10 minutes) or other game's handoff is ignored and deleted.
- Site (`apps/web/src/updater.test.ts`, `apps/web/scripts/make-sw.test.mjs`): `movePlan` gives `current` for the same or an unknown latest, `blocked` for a newer one with another live room mark, `switch` otherwise; after the pin is removed `pickPageCache` serves the worker's own version, with the other tab's pin it serves the old one.
- Pinned site, by hand on a preview in headless Chromium (no service-worker test runs in CI, `docs/limitations.md`): a room on version A, release B, tap: the tab lands on B in a new room of the same world; with a second tab in a room: it stays on A with "Still the old version"; with storage blocked: the network reload lands on B.
- Lobby `roomMeta` (`createRealtimeTable`): a new world shows the size as unavailable to the owner and a guest; a day-end save while playing, then back to the lobby: both see the same size; a Failed write and a Stale write leave the value; a write that completes while the owner reconnects is set on its next host term; a guest's `@config` with `saveBytes` changes nothing; a Continue room shows the row's size before any save; a turn-based game's view and commit have no `roomMeta` key; the 2C desktop hint at 2 MB + 1 byte on a phone owner.
- Characters: device suggestion, confirm, pick another, new; unassigned items stay out of reach; reassign.
- No free character (d162, `createRealtimeTable`): in a new world, and in a world where every saved character is taken, a mid-day joiner with approval off is admitted at the next admission step with a new character and no owner prompt; with approval on the prompt is only "Let in" / "Refuse" and "Let in" admits with a new character; with one free character the full prompt (play as, pick, new) appears with approval off and on; a new character that does not fit (d143) leaves the joiner pending with "The world is full for this version."; in the lobby a joiner with no free character gets a new one with no prompt.
- Character churn at the limit (d143): fill the world to the limit, then join and leave 30 devices in one day, half with new characters and half picking existing ones, names of 32 escaped characters. Each admission either passes (and `bound` stays within the limit) or keeps the joiner pending with "The world is full for this version."; every message of 1B "Message that installs the state" stays under its cap throughout and the simulation never pauses. A save at the limit loads, resumes and still fits every cap.
- Characters and units (d148), one fixture: sell one plank by hand (200), let a minute fold, end the day, save, export, import and restore. The same integer appears in the snapshot, the `samples` point that graph 1 plots against `startMoney + quota`, the day-end report, the save `data`, `meta.money`, the exported file, the Continue list row and the restored world's `money`.
- Mid-day joiner (d140): with approval off and on, the joiner gets no game data until the owner picks its character; with approval on, "Refuse" kicks it. Also: a join during a day shift or away stays pending; a reload of the pending joiner or a host re-announcement keeps it pending; the chosen character is attached at the same tick boundary as the enlisting; an already admitted seat that reconnects is not prompted. The owner drops after the pick but before the relay's `committed` for the head holding the seat: the joiner stays pending, receives no full, its character stays unassigned, and the owner is prompted again (2A "Seat lifecycle"). A seated player leaves: its character becomes unassigned with its items at the next tick boundary.
- Import of a file from another device makes the importer the owner.

## Docs this slice updates

`docs/mine-or-die/save-and-resume.md` ("How it would work" becomes "How it works"), `docs/limitations.md` (save and resume moves out of "Not built yet"), `games/README.md` (the `saves` hooks), `docs/game-catalog.md` (row "Save and resume beyond the life of a room" becomes `v1`), `docs/architecture.md` (room metadata; a move removes the pin and carries the world through the update path), `docs/limitations.md` (the pin of another tab's room blocks a move).

## Done when

- The tests pass, plus the full check in [README.md](README.md).
- A world can be played, closed and continued the next day on the same phone with one old and one new player.
- The pinned-site check by hand (Tests) moves a running world from one preview version to the next.
- Open design findings (end of this file): all entries closed and independently reviewed.

## Demo D4 script

1. A 60 s video: play a day, the day-end save, close, the entry screen's Continue list, continue, a returning friend is matched by device, a new friend joins mid-day, waits on "Waiting for the owner" and gets a new character.
2. Export on one device, import on another, continue there.
3. Reload the owner's page during play; the guests wait, and play goes on by itself when the page is back (d147), with no "Go on" tap.
4. The preview link.

## Defaults

- The world name defaults to "World of (owner name), (date)".
- The export file is gzipped JSON; it is not encrypted.
- Only the owner's page warns on unload (best effort); guests lose nothing by leaving.
- After "Continue in new version", the guests see "The owner moved to a new version. Ask for the new code." They are not moved automatically.

## Open design findings (resolve in this slice's design pass, before coding)

From the third build-readiness review. Line numbers are from the review and may have moved. Each entry is closed only with a `createTable` / `createRealtimeTable` reproduction first, then a fix, then an independent review.

### R3-B3 · BLOCKER

- **Defect:** Same-room recovery can execute a saved action twice and expose a restore that the relay never stored. A link-loss capture can be ahead of the checkpoint. If it includes guest action 7 and the relay has only 6, Install step 3 throws away the saved verdict for 7 and invites the guest to retry it against a world where its effect already exists. Starting the run right after a local commit also lets a second disconnect bypass the restore after the commit was lost.
- **Evidence:** `docs/mine-or-die/specs/2b-save-resume.md:112`, `:179`, `:182`, `:184`, `:186`, `:187`, `packages/realtime/src/actions.ts:86`, `packages/game/src/session.ts:438`, `:476`.
- **Smallest fix:** Merge action high-water marks in both directions for the same round, keeping the verdict at the saved mark and explicitly refusing checkpoint-only effects lost to rollback. Reconcile against the current roster before the candidate head is built, and choose a 2C world epoch greater than both the saved and checkpoint epochs. Keep the candidate fenced until relay acceptance. Test disk ahead of checkpoint with a retry, a departure during load, and a disconnect both before storage and after storage but before confirmation.

### R3-M2 · MAJOR

- **Defect:** Moving one tab can erase the active room mark of another tab in the same game, and a final-only update close starts capture before its reason is delivered. Both tabs write the same key and the updater checks for other rooms only after deleting it. Changing the key's value to include a world id also breaks the current numeric heartbeat reader unless the reader changes.
- **Evidence:** `docs/mine-or-die/specs/2b-save-resume.md:111`, `:129`, `:145`, `:155`, `:161`, `packages/react/src/room-mark.ts:12`, `:86`, `apps/web/src/updater.ts:52`, `:149`, `packages/net/src/client.ts:335`.
- **Smallest fix:** Give each live tab or room its own mark, keep legacy numeric marks readable, and bind recovery's world id to the owner seat and resumed room. Test two tabs of Mine or Die in distinct rooms. Classify teardown once with the final close reason available, and test the actual net status-then-closed order.

### R3-M6 · MAJOR

- **Defect:** A save taking longer than the host watchdog can resume gameplay during final Leave or Move. The shell freezes the worker without commits while waiting on local storage, so the playing relay can remove and re-elect the owner before the write settles. The ordinary reconnect path then resumes the run while the old capture is still being used to leave or move.
- **Evidence:** `docs/mine-or-die/specs/2b-save-resume.md:98`, `:99`, `:117`, `:141`, `:179`, `packages/relay-core/src/hub.ts:117`, `:667`, `:675`.
- **Smallest fix:** Keep a shell-level finalization fence across term changes and reconnects, with a bounded relay-visible hold and no playable head until the operation explicitly unfreezes or closes. Prove that a write held past the watchdog and an owner reconnect produce neither extra ticks nor a second room-opening attempt.
- **Note:** The review called this independent of the failed-Leave-save choice; d152 (Retry, Export backup, Leave without saving) now answers that choice. The fence is still open. May be partly resolved by d152, confirm in the design pass.

### R3-M7 · MAJOR

- **Defect:** The compatibility tests require a create-time version mismatch that the protocol cannot express and a no-mutation resume that the current relay cannot provide. Create names its own version and opens a new room. Resume sends only a token and code, so the relay replaces the old socket before the new page can reject the welcome.
- **Evidence:** `docs/mine-or-die/specs/2b-save-resume.md:225`, `docs/mine-or-die/specs/2c-stream-scale.md:205`, `:206`, `packages/protocol/src/index.ts:90`, `:101`, `packages/relay-core/src/hub.ts:475`, `:521`, `:531`, `packages/game/src/session.ts:745`.
- **Smallest fix:** Test old and new creates into their own version, and cross-version joins for refusal. For guarded resume, define additive identity checks before replacing the socket and state exactly what the released Step 1 client's untagged resume can guarantee. Test a mismatched page while the matching owner is still connected. Correct the seat-limit matrix to test each legacy game's cap and a 21st refusal in the 20-seat Mine or Die room.
- **Also touches:** 2C "Version fences" (a pointer is there).
