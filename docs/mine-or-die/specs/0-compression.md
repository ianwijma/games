# Core slice 0C: compressed state (d171)

Core only (`packages/*`), for every game. Runs alongside 1A. 1B does not wait for it, and the 1B world-full limit is never set from a compression ratio (d172). No demo of its own (d133): it ends at a measurements table. Status: **done**. The design pass settled every item below as decisions 240-245; see "Built" and "Measured" at the end.

## Goal

Game state is compressed before it goes over the line, at the cost of some CPU (d171). This holds for every game, turn-based and real-time. Size limits then count the compressed bytes. Mine or Die's step 1 world-full limit does not grow from this: it stays computed on the uncompressed bound (d172). Rules stay pure: nothing in `setup`, `apply`, `view`, `tick` or `onDeadline` changes.

## Before code

The design pass. It reads the code below, closes "Design pass must settle", takes the measurements in "Measurements required", and gets an independent review (README, "Slice status"). Then the lead records the core change as a decision (d113).

## What the code does today

### Finding: the relay never inspects state

The relay parses every frame as JSON, but treats `state` and every `d` as an opaque value. It checks only the size of the whole frame. So the relay needs **no change** to carry a compressed state, if that state is still a JSON value (a string).

| What                      | Where                                                                                                   | What it does with state                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Contract                  | `packages/protocol/src/index.ts:4-5`                                                                    | "It never interprets game payloads (`Json` fields)."                                                             |
| Frame size                | `apps/relay/src/server.ts:321-325`                                                                      | `maxPayload: LIMITS.maxMessageBytes` (256 KiB, `packages/protocol/src/index.ts:211`); `perMessageDeflate: false` |
| Frame type                | `apps/relay/src/server.ts:396-402`                                                                      | A binary frame gets `bad-message`; text frames go to `decode`                                                    |
| Decode                    | `packages/protocol/src/index.ts:239-254`                                                                | Length check (`:240`, string length), depth check, `JSON.parse`                                                  |
| Validate `commit`         | `packages/protocol/src/validate.ts:111-132`                                                             | `state` must only exist (`:112`); `out[].d` must only exist (`:31-36`)                                           |
| Store checkpoint          | `packages/relay-core/src/hub.ts:722-726`                                                                | `room.checkpoint = { seq, state: msg.state }`, as is                                                             |
| Forward `out`             | `packages/relay-core/src/hub.ts:745-755`                                                                | Each `out.d` re-sent as `msg.d`, as is                                                                           |
| Forward `send`            | `packages/relay-core/src/hub.ts:713-719`                                                                | `d` re-sent as is; volatile dropped above 64 KB queued (`:148`, `:717`)                                          |
| Hand checkpoint to a host | `packages/relay-core/src/hub.ts:647`                                                                    | `{ t: "host", checkpoint }`, as stored                                                                           |
| Re-encode on send         | `apps/relay/src/server.ts:374`                                                                          | `encode` = `JSON.stringify` (`packages/protocol/src/index.ts:234-236`)                                           |
| State file                | `packages/relay-core/src/snapshot.ts:136-140`, `apps/relay/src/persistence.ts:121-143`                  | Checks only that `state` exists; writes it as JSON                                                               |
| Version gates             | `packages/relay-core/src/hub.ts:467-468`, `:503-504`, `:522-523` (protocol); `:509-510` (`gameVersion`) | `unsupported-version`, `game-mismatch`                                                                           |

### Where state is made and sent today

| Message                                | Made                                                                                                                                                                       | Sent                                                                                                      | Size check today                                                                                                     |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Turn-based commit (checkpoint + views) | `commit`, `packages/game/src/session.ts:401-435`; views `viewOut`, `:380-398`                                                                                              | `client.commit`, `packages/net/src/client.ts:163-172`                                                     | None in the session; the relay frame cap. Test cap 32,000 (`session.commitsize.test.ts:10`)                          |
| Real-time save (periodic commit)       | Worker: every `SAVE_EVERY` = 7 ticks (`packages/realtime/src/types.ts:19`), `simulation.ts:466-469`, cloned and sized by one stringify (`simulation.ts:63-67`, `:472-476`) | `packages/realtime/src/session.ts:534-554` through `driverCommit`, `packages/game/src/session.ts:438-451` | `MAX_SAVE_BYTES` 48,000 (`types.ts:50`): raw state bytes + `commitOverhead` (`packages/game/src/session.ts:723-730`) |
| Takeover and end commits               | `packages/game/src/session.ts:330-376`; end `:467-474`                                                                                                                     | `client.commit`                                                                                           | The relay frame cap                                                                                                  |
| Full game (`k: "f"`)                   | `sendFull`, `packages/realtime/src/session.ts:398-424`; called at `:481`, `:499`, `:639-640`                                                                               | `ctx.send`, reliable                                                                                      | `MAX_FULL_GAME_BYTES` 48,000 (`types.ts:52`): shell + raw state bytes (`session.ts:410-419`)                         |
| Snapshot (`k: "s"`), 15 a second       | `simulation.ts:510-520`                                                                                                                                                    | `packages/realtime/src/session.ts:505-519`, volatile                                                      | None; target 1,500 bytes (`types.ts:54`)                                                                             |
| Event batch (`k: "b"`)                 | `simulation.ts:523-`                                                                                                                                                       | `packages/realtime/src/session.ts:520-533`, reliable                                                      | None                                                                                                                 |

Reading side:

- A new host reads the checkpoint synchronously: `structuredClone(checkpoint.state)` in `initHost`, `packages/game/src/session.ts:331-333`, from the `host` event (`packages/net/src/client.ts:428-436`).
- A guest reads a full game in the `"f"` case, `packages/realtime/src/session.ts:988`.
- Transports: the WebSocket transport drops every non-string frame (`packages/net/src/transport.ts:42-45`) and sends `encode(message)` (`:53-54`). `localTransport`, used by `createTable` and `createRealtimeTable`, copies every message through JSON (`:64`, `:82-90`).

## What is compressed

| Message                                | Compressed?              | Why                                                                                  |
| -------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------ |
| Commit `state` (checkpoint, the head)  | Yes, all games           | The largest message; 4.3 a second in real-time; stored by the relay and in its file  |
| Full game `s`                          | Yes                      | Same size as the save; to one guest at a time                                        |
| Takeover and end commits               | Yes                      | Same `state`                                                                         |
| Turn-based views in `out[].d`          | Yes, above a threshold   | One per peer per move; small games stay below the threshold                          |
| Real-time snapshots                    | No, by default           | Small (1,500 bytes target), 15 a second, latency matters. Measure; see "Design pass" |
| Event batches, actions, controls, chat | No                       | Small                                                                                |
| Relay control messages                 | No                       | Not game state                                                                       |
| 2C area payloads and the 2C head       | Yes, when 2C builds them | They are game state; 2C uses the same codec                                          |

Below a threshold (to settle), a value is sent raw: deflate and base64 make a small value larger.

## Where

On the clients only, because the relay is opaque. Two places can do it:

| Layer                                          | How                                                                                     | For                                             | Against                                                                                                                                                                                   |
| ---------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. `@games/net` (`RoomClient`)                 | `commit` and `send` encode `state` and `d`; the `host` and `msg` events decode them     | One place; every game gets it                   | `net` takes no runtime dependencies (`CLAUDE.md`); it must know which `d` is state                                                                                                        |
| B. `@games/game` session and `@games/realtime` | The session encodes at `commit` and `viewOut`; realtime at `sendFull` and in the worker | Knows what is state; can size the real envelope | Two places; `game` takes no runtime dependencies either                                                                                                                                   |
| C. WebSocket `permessage-deflate`              | Turn on `perMessageDeflate` in `apps/relay/src/server.ts:324`; browsers negotiate it    | No client code; no version change               | The relay holds a zlib context per socket and spends CPU on every frame (`docs/deployment.md:762-764`); the host cannot see the compressed size, so limits cannot count it (against d171) |

C does not meet d171's "size limits count the compressed bytes". It stays a fallback only.

## Format options

| Option                                 | Sync?       | Dependencies                            | Notes                                                                                                 |
| -------------------------------------- | ----------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `CompressionStream("deflate-raw")`     | No (stream) | None (platform)                         | Smallest header. Async: the commit path is sync today (`packages/game/src/session.ts:401-435`)        |
| `CompressionStream("gzip")`            | No          | None                                    | 18 bytes more per value than deflate-raw; same as the 2B save blob (`2b-save-resume.md:47`)           |
| A small sync deflate and inflate in JS | Yes         | A library (e.g. fflate) or our own code | Fits today's sync commit and `initHost`. A library breaks the no-dependency rule for `game` and `net` |
| Node `zlib` sync                       | Yes         | Node only                               | Tests only; not in browsers                                                                           |

How the bytes ride:

| Wire form                           | Works today?                                                                                                                                                   | Cost                                                                                            |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Base64 string inside the JSON frame | Yes: a string is a `Json` value; no escaping needed                                                                                                            | +33% on the compressed bytes                                                                    |
| Binary WebSocket frame              | No: the relay refuses binary (`apps/relay/src/server.ts:398`), the client drops it (`packages/net/src/transport.ts:43`), `localTransport` is JSON only (`:64`) | A new frame format in `protocol`, relay changes, a `PROTOCOL_VERSION` bump. Out of scope for 0C |

Default for the design pass to confirm: base64 in the JSON frame. Every compressed value is wrapped so a reader can tell it from a raw value (form to settle).

**Never larger.** If the compressed form (with base64 and wrapper) is not smaller than the raw JSON, the raw value is sent. So a wire value is at most the raw JSON plus a fixed wrapper. The wrapper must fit in `WRAPPER_RESERVE` (64 bytes), which 1B already reserves in its limit from step 1 on, with or without 0C; so `worldLimitBytes` is the same number before and after 0C lands (d172, 1B "World-full limit"). A wrapper form larger than 64 bytes is not allowed.

## Sync or async, tick loop and save cadence

- Rules stay pure. Compression runs on the clone after `tick`, never inside `apply`, `tick`, `view` or `onDeadline`.
- The save is made in the worker (`simulation.ts:472-476`) and committed on the page (`session.ts:534-554`). Compression can run in the worker after the stringify it already does, or on the page. Either way the tick loop must not wait for it.
- An async codec means a save is committed later than its tick. Saves must still commit in `seq` order: one queue, a newer save replaces a waiting one.
- The worker pauses 15 ticks (500 ms) past the last confirmed save (`simulation.ts:409-412`, `types.ts:20-23`). Compression time adds to that wait. At 4.3 saves a second there are 233 ms between saves.
- The size check moves after compression: it measures the encoded message as sent, not `bytes + commitOverhead` (`session.ts:536-537`).
- A new host's takeover reads the checkpoint at once today (`packages/game/src/session.ts:331-333`). An async inflate makes the takeover async. Host migration is subtle (`CLAUDE.md`): reproduce with `createTable` first.

## Browser and Node support

| Platform                | Version in use                                                                     | `CompressionStream` with `deflate-raw`                       |
| ----------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Relay                   | Node 22.23.5 (`apps/relay/Dockerfile:2`, `:10`); the relay does not compress       | Not needed                                                   |
| Tests and CI            | Node 22 (`.github/workflows/ci.yml:28`), `engines` `>=22.12` (root `package.json`) | Present in Node 22 (recalled; check in the design pass)      |
| Safari (iPhone)         | Not pinned in the repo; `tsconfig.base.json:4` targets ES2022                      | 16.4 and later (recalled; check)                             |
| Chrome, Firefox         | Not pinned                                                                         | Chrome 103, Firefox 113 (recalled; check)                    |
| `Uint8Array` `toBase64` |                                                                                    | Newer than the above (recalled); a `btoa` fallback is needed |

The repo names no oldest supported browser. The design pass checks these numbers against the vendors' docs.

## CPU cost on a phone

To be measured. Today the host already stringifies the whole round 4.3 times a second (`simulation.ts:63-67`). 0C adds a deflate and a base64 of the same text at that rate, and an inflate on a guest per full game and on a new host per takeover. `docs/mine-or-die/runtime-study.md` has gzip sizes for synthetic saves but no phone timings for this rate.

## Mixed rooms and versions

Who can meet whom (`docs/architecture.md:200-208`, `:415-431`; `docs/releasing.md:90-104`):

| Case                        | What happens without a gate                                                                                                                         |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| New client, old relay       | Works: the relay is opaque. Per-version layout never pairs them anyway                                                                              |
| Old cached client, new host | The old client reads a wrapped string as its state or view and breaks. Possible on the single-relay layout: a pinned old site reaches the new relay |
| New client, old host        | The new reader sees raw values; works if readers accept raw (they must, for "Never larger")                                                         |
| Old client becomes host     | It takes over a compressed checkpoint it cannot read. The room breaks                                                                               |
| Relay state file            | A restored checkpoint has the old form; the relay ignores a file of another `PROTOCOL_VERSION` (`docs/architecture.md:419-422`)                     |

- A capability flag in join `meta` cannot fix the last two rows: an old client never sends it, and the host role can move to it.
- `gameVersion` fences one game, and is per game (`2a-owner-leads.md:162-175`). 0C changes every game at once; bumping every game's version for a core change mixes the two fences.
- **Likely: bump `PROTOCOL_VERSION` to 2** (d113 allows it for an incompatible change). The relay code does not change except the constant. Old clients get `unsupported-version` and the "A new version is out. Reload" screen (`packages/net/src/client.ts:526`). On the per-version layout nothing ends early; on the single-relay layout every release already ends every room (`docs/releasing.md:101-104`).
- The design pass confirms the layout in production (`docs/architecture.md:386` and `docs/deployment.md:801-803` disagree).

## Impact on the other games

| Game        | Kind       | What changes                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Boxed In    | Real-time  | Saves and full games compressed. Tests compare the raw commit with `MAX_SAVE_BYTES` through `realtimeCommitMessage` (`packages/realtime/src/testing.ts:641-690`): `games/boxed-in/src/game.test.ts:1210-1219`, `:1230-1242`, `bots.test.ts:506-516`. `:1218` expects the commit to be larger than the save, which is false once compressed. The helper must give the wire message. Load script `apps/relay/scripts/boxed-in-load.ts:140`, `:217-227`, `:865-875` |
| Ohno!       | Turn-based | Commits (about 8 KB, `docs/deployment.md:758-759`) and views compressed above the threshold. Its `createTable` tests must still pass; an async codec changes message timing in the harness                                                                                                                                                                                                                                                                       |
| Tic-tac-toe | Turn-based | State and views are below any sensible threshold: sent raw. Tests should not change                                                                                                                                                                                                                                                                                                                                                                              |

`packages/game/src/session.commitsize.test.ts` checks raw sizes against 32,000; it measures the wire message after 0C.

## Measurements required before relying on it

| Measure                                                                             | Where                                  |
| ----------------------------------------------------------------------------------- | -------------------------------------- |
| Real ratio of a Mine or Die world at the 1B limit (raw, deflate, deflate + base64)  | 1B's envelope test world               |
| Ratio of the widest form (`widest(round)`) next to a real world at the same `bound` | Same; the widest form repeats far more |
| Time per checkpoint (stringify + deflate + base64) on a mid-range phone, as host    | A real phone, 4.3 a second, 10 minutes |
| Inflate time of the same on a guest and on a takeover                               | A real phone                           |
| The base64 effect: wire bytes with and without it                                   | Node test                              |
| Boxed In and Ohno!: ratio and time per commit                                       | Their existing size tests              |
| Snapshot: ratio and time at 1,500 bytes, 15 a second                                | Boxed In, 20 seats                     |

None of these numbers may be assumed in a spec until measured.

## Design pass must settle

1. Layer: A (`net`) or B (session and realtime). C is a fallback only.
2. Codec: async `CompressionStream`, or a sync inflater. If sync: our own code or an exception to "no runtime dependencies" for `game` and `net`.
3. Where the save is compressed: worker or page; how the page keeps the raw copy it needs (`latest`, `sentSaves`, `confirmed`, `session.ts:543-547`).
4. Async takeover: how `initHost` waits for an inflate without breaking host migration.
5. Whether async compression works in `createTable` and `createRealtimeTable` with their stepped clocks, or the harness needs a sync codec.
6. Threshold below which values are sent raw.
7. Wrapper form of a compressed value, and how a reader tells it from a raw state.
8. Whether snapshots are compressed (from the measurement).
9. `PROTOCOL_VERSION` 2, or another fence; and which relay layout production runs.
10. New names and meaning of `MAX_SAVE_BYTES`, `MAX_FULL_GAME_BYTES` and `commitOverhead` once they count wire bytes.
11. The oldest browser versions supported, and the base64 fallback.

## Tests

- Round trip: every value the codec writes, it reads back equal (`JSON` equal), for raw and compressed forms.
- Never larger: a value that does not compress (random text) is sent raw; its wire form is at most raw + wrapper.
- Determinism untouched: the same seed and inputs give the same state with 0C on and off (Boxed In's test, `game.test.ts:1245`).
- Size checks count wire bytes: a save whose raw JSON is over 48,000 but whose wire form is under is sent; one whose wire form is over is not, and the worker pauses.
- Host migration with `createTable` and `createRealtimeTable`: kill the host after a compressed commit; the new host reads it and play goes on.
- Mixed versions (relay socket test): a client with the old `PROTOCOL_VERSION` gets `unsupported-version` on create, join and resume.
- Relay state file: a compressed checkpoint is written and restored as is.
- All existing tests of Boxed In, Ohno!, tic-tac-toe and the packages pass, with size tests measuring the wire message.

## Done when

- The design pass items are settled, reviewed, and recorded as a decision (d113).
- Every game's commits, full games and (above the threshold) views go over the line compressed.
- `MAX_SAVE_BYTES` and `MAX_FULL_GAME_BYTES` count wire bytes.
- The measurements table is filled in and attached to the PR. It does not change `worldLimitBytes` (d172).
- `npm test && npm run typecheck && npm run build`, `npm run lint`, the asset and version checks pass.
- `docs/architecture.md` ("Compatibility"), `docs/limitations.md` ("Save size") and `docs/deployment.md` ("What would move these numbers", "Not built yet") say what is built.

## Built

| Item                | Settled as                                                                                                     | Decision |
| ------------------- | -------------------------------------------------------------------------------------------------------------- | -------- |
| 1 Layer             | A: `@games/net` (`packages/net/src/pack.ts`, outbox and inbox in `client.ts`)                                  | 240      |
| 2 Codec             | Platform `CompressionStream("deflate-raw")`, async, no dependency                                              | 240      |
| 3 Where the save is | On the page, in net; the page keeps its raw copies; `latest` is set only once the save went out                | 242      |
| 4 Async takeover    | The inbox unpacks the `host` frame before `handle()`, so `initHost` stays sync                                 | 242      |
| 5 Harness           | Node sync zlib, same bytes (`setPackCodec`); `settle` waits for `packIdle()`; one serial codec chain           | 244, 246 |
| 6 Threshold         | 1,024 JSON characters (`PACK_MIN_CHARS`)                                                                       | 241      |
| 7 Wrapper           | `"~z1:"` + base64; raw strings starting with `~z` escaped as `"~z0:"`; at most raw + 6 bytes                   | 241      |
| 8 Snapshots         | Not packed (a real 20-seat snapshot is 674 bytes, under the threshold)                                         | 240      |
| 9 Fence             | `PROTOCOL_VERSION` 2; relay first; production runs the single relay                                            | 245      |
| 10 Limits           | `MAX_SAVE_BYTES`, `MAX_FULL_GAME_BYTES` unchanged in name and value; count the whole frame as sent             | 243      |
| 11 Browsers         | Safari/iOS 16.4, Chrome 103, Firefox 113 (`deflate-raw`); base64 by `btoa`/`atob` (`toBase64` is Safari 18.2+) | 245, 247 |

## Measured

Node 22, average of 20 runs (the Boxed In and Ohno! size tests; `PACK_MEASURE=1` prints them. The Mine or Die numbers are from before slice 2C, which removed their test along with the world-full limit). Packed = the wire string with prefix and quotes.

| Case                                              | Raw bytes | Deflate | Packed    | Pack ms | Unpack ms |
| ------------------------------------------------- | --------: | ------: | --------- | ------: | --------: |
| Mine or Die world at the 1B limit (full of belts) |    14,206 |   2,248 | 3,006     |    0.55 |      0.33 |
| Mine or Die `widest(round)` at the same bound     |    39,983 |   1,853 | 2,478     |    0.52 |      0.50 |
| Boxed In save, 20 seats                           |    25,670 |   7,370 | 9,834     |    1.06 |      0.51 |
| Boxed In whole commit, worst legal (wire)         |    30,357 |         | 10,434    |         |           |
| Boxed In snapshot, real, 20 seats                 |       674 |     168 | 674 (raw) |       0 |         0 |
| Ohno! commit state, 12 players                    |     7,195 |   1,390 | 1,862     |    0.40 |      0.19 |

Base64 adds 33% to the deflated bytes (the Deflate and Packed columns). Not measured yet: times on a real mid-range phone as host (4.3 saves a second for 10 minutes) and inflate on a phone guest and takeover. Until then no spec may assume phone timings; the Node times are about 1 ms per save. None of this changes `worldLimitBytes` (d172).

## If 0C slips

1B does not wait. It ships with uncompressed envelopes and the same world-full limit: the limit is computed on the uncompressed bound either way (d172, 1B "World-full limit"). 0C only lowers the bytes sent; it never raises the step 1 limit.
