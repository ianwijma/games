# Step 4: sound

One slice, client only: no change to rules, saves, the wire or the game version. Ends at demo D8 and the step 4 release (d111). Needs [3b-finish.md](3b-finish.md).

## Goal

Effect sounds for about everything in the game, plus the chiptune music of d110 (d139). Steps 1 to 3 are silent.

## Files

All in `games/mine-or-die/src/client/sound/` unless named.

| File          | What                                                                                           | State   |
| ------------- | ---------------------------------------------------------------------------------------------- | ------- |
| `synth.ts`    | Layers of oscillators and noise on any audio context; `bake` makes a buffer of a patch          | Built   |
| `effects.ts`  | `EFFECTS`, `LOOPS` (machines) and their measured `LEVELS`                                       | Built   |
| `tunes.ts`    | The three tunes as data, bars to notes                                                          | Built   |
| `arrange.ts`  | Which tune when (`phaseAt`), the order of sections for a day (`arrange`)                        | Built   |
| `music.ts`    | `playTune`: hands notes to the context ahead of time                                            | Built   |
| `player.ts`   | The audio context's life, one-shots, loop voices, the music. The only file that owns a context  | To do   |
| `mixer.ts`    | Pure: the frame's wishes in, what plays out (distance, gaps, voices)                            | To do   |
| `sources.ts`  | Pure: which machines and belts near a point sound; what changed in a chunk                      | To do   |
| `director.ts` | Pure: each frame's facts in, wishes, loops and music out. Holds all memory between frames       | To do   |
| `useSounds.ts`| The hook the board uses: makes player and director, listens for taps, visibility and chat       | To do   |

`Board.tsx` gets: the hook, one `sounds.frame(...)` call at the end of the frame loop, `sounds.ui(name)` where the page itself acts, and `sounds.sent(action)` with `sounds.answered(action, outcome)` around every `handle.act`.

One additive change in the shared packages, for the chat sound: `RealtimeBoardProps.chat` also carries `messages: Pick<ChatChannel, "subscribe" | "getSnapshot">` (`packages/realtime/src/client.ts`, passed in `packages/react/src/RealtimePlay.tsx`). Today a board cannot see the room's messages.

### Between the files

```ts
// player.ts: the only one that knows Web Audio
interface SoundPlayer {
  tap(): void;                       // from a tap or key: make, resume or replace the context
  setOn(on: boolean): void;          // the shared switch
  setHidden(hidden: boolean): void;
  play(name: EffectName, volume: number, pan: number, own: boolean): void; // counts voices
  loops(wanted: readonly LoopVoice[]): void;   // the whole wanted set; the player fades to it
  music(wish: MusicWish | null): void;         // null: fade out and stop
  destroy(): void;
}
interface LoopVoice { id: string; loop: LoopName; volume: number; pan: number; seed: number }
interface MusicWish { day: number; dayMinutes: number; seconds: number; rate: number } // seconds: day clock
// mixer.ts
interface Wish { name: EffectName; own: boolean; volume: number; pan: number; distance: number }
// director.ts: frame facts in, { wishes, loops | null (not looked up now), music } out
```

## Triggers

The owner's page and a guest's page use the same sources: both hold an area cache, and get events and snapshots. "Own" is at full volume; "at a place" falls with distance and pans.

### Game state (all read per frame from the head; the first frame and a `restored` frame only set the memory)

| Effect      | Trigger                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------- |
| `dayPassed` | `head.phase` goes from "day" to "shift"                                                     |
| `dayFailed` | `head.phase` goes from "day" to "over"                                                      |
| `gameOver`  | The round's phase (`props.phase`) becomes "ended"                                           |
| `newDay`    | `head.phase` goes from "shift" to "day"                                                     |
| `prices`    | The price slip opens (`slip` turns true), 0.6 s later when a `newDay` just played           |

### Moving

| Effect | Trigger                                                                                                                                                                                                                                      |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `step` | Every `stepTiles` (3, one stride of the drawn walk) a drawn player moved; a move of more than 2 tiles in a frame only sets the memory. Everyone, at their place. The memory is by player id: a seat number moves when someone leaves       |
| `bump` | Own. The stick or keys push, the predicted position stood still for 120 ms, and the tile ahead in the pushed direction is water or a mountain (`tileAt(...).ground` is not ground). Once; again only after you moved, and at most each 1 s |

### Digging

| Effect              | Trigger                                                                                                                                                                                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mineHit`, `chopHit` | A player with `working` (job 1 or 2), at the moment `swingFrame(now)` enters frame 2, the strike that is drawn. The swing clock is shared, so all hits of a frame fall together and the mixer keeps the nearest                                                 |
| `treeFall`          | A live chunk change (below): a tile that had a tree has none, at its place                                                                                                                                                                                       |
| `oreOut`            | A live chunk change: a mine's status became "empty"; or `ore` of a tile went from something to nothing and no mine covers the tile (dug out by hand, which takes 10 minutes or more)                                                                              |
| `pickUp`            | Own `gain` event of an ore, wood or a sapling: what work gives                                                                                                                                                                                                   |
| `craftDone`         | Own `gain` event of anything else: no recipe gives those three. A craft whose output goes on to a later group gives no `gain` and is silent                                                                                                                      |

### Building and items

| Effect                    | Trigger                                                                                                                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `place`, `remove`, `turn` | Own: the action is accepted. Others: a live chunk change adds or removes a building, or changes its `rot`. A changed kind counts as `place`                                                           |
| `turn` (ghost)            | Own: R or the Turn button with a building in hand                                                                                                                                                   |
| `moveItem`                | Own: `move`, `machinePut`, `machineTake`, `grab` accepted                                                                                                                                            |
| `sell`                    | Own: `sell` accepted                                                                                                                                                                                 |
| `select`                  | A tap on a slot that sends nothing, a recipe picked, a mine's ore picked, a craft queued or cancelled, a vote                                                                                         |
| `refused`                 | Any note that says no (`showNote`): a refused action, a `note` event, or a refusal of the page itself                                                                                                |

**Own and chunk change, once.** Your own accepted build and the chunk change it causes are two reports of one thing, and the chunk change often comes first. The answer is what plays, always; the chunk change of your own build never does. When a `place` or `remove` is sent, its anchor tile is noted. A chunk change on a noted tile takes one note away and is silent, also in quiet time. A refused or cancelled action takes its note away; a note nobody took is dropped 5 s after the answer. A `place` that turns a belt (`GhostTile.over` is "turn") plays `turn`, and `confirmBuild` says so.

### Interface

| Effect           | Trigger                                                                                                                                       |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `open`, `close`  | The number of open things goes up or down: the sheet, a machine panel (with the sheet: one), another player's items, the menu, the overview, a building's options. Not when the day ends |
| `chat`           | `chat.messages`: a new last `id`, from someone else, with `at` later than `serverNow()` was when the board came up                            |
| `joined`, `left` | A player id that is new in, or gone from, `head.seats` (a seat, so also a player let in). Not your own                                         |

### Machines (loops)

- `mine` status "working"; `smelter` and `crafter` status "working" (`minesOf`, `machinesOf`); `arm` mode 1 (moving, `armsOf`); `belt` a tile whose run has an item on that tile and is not blocked.
- Looked up 4 times a second, only in the chunks within `hearingTiles` of you, from lists that are made again only when a chunk's version changed. Belts: the tiles within 6 of you.
- While the factory stands (`factoryRate` is 0: the day is over, or the world waits for "Go on") there are no loops. The same when no snapshot came for 2 s (the owner is away).

### Later, after the rebase on 3B

An axe or pickaxe makes work twice as fast: strikes follow the drawn swing, so nothing changes unless 3B changes the swing's pace. Planting a sapling: `plant`, own on the accepted action, others on the live chunk change (a tree where there was none). A tree growing up is silent. "Too much coal" is a label: silent, and its machine is not working, so its loop stops.

## Live chunk changes

A chunk change makes sound only when it is news, not when the page catches up.

- `InstalledChunk` gets `whole: number`: a number that is new for every full install and carried on by diffs (`AreaCache` counts them). A full chunk, a restored cache, a new stream after a reset and a renumbered version therefore never look like a diff. This is page memory, not wire.
- The director keeps, for the chunks within `hearingTiles`, the last content it saw. It compares only when `whole` is the same and the version moved.
- A chunk is listened to only after it was within hearing for 2 s: walking back to a chunk brings one diff with everything that happened there.
- Many changes in one diff are normal: a line of belts comes a few at a time. The mixer plays the nearest of each effect.

**Quiet time.** After any of these, snapshots, chunks and events only set the memory for 3 s, and nothing they say plays: the board coming up, a `restored` frame, another cache, `cache.resets` moving, the page shown again after being hidden, a gap of more than 1 s between frames, the first snapshot after 2 s without one, "Go on", and a jump of your own position by more than 8 tiles. Own taps and answers still sound. The day's end and start still sound after "Go on" and a jump.

## Limits (`mixer.ts`)

- Volume at distance d: `(1 - d / hearingTiles)^1.5`; pan `dx / hearingTiles * 0.7`. The listener is your drawn position, or the camera when you have no seat.
- Per effect at most one per `gap` (default 60 ms, `step` 90, `place`, `remove` and `turn` 80), own and others counted apart. In one frame your own comes first, then the nearest.
- At most `maxEffectVoices` (12) at once, of which others and places take at most 6. Your own and the game state's sounds may always start: the oldest place sound is cut (10 ms fade).
- Loops: at most `maxMachineVoices` (6), at most 2 of one kind and 1 of belts, nearest first. A voice stays with its machine while it is among the nearest. Fade 0.3 s. Each machine starts at another point of the loop and at a pitch 3% up or down (from its tile), so two never beat against each other.
- Every effect and loop is baked into a buffer once per context, so a sound costs one buffer source, one gain and one panner. Nothing is allocated per frame when nothing sounds.
- A limiter (`DynamicsCompressorNode`, threshold -10 dB, ratio 12) sits before the speaker.

## Music (d110)

- The tune is `phaseAt(dayMinutes, elapsed)`, with elapsed = day length less the snapshot's `left`. The order of sections is `arrange(tune, day, ...)`: as written first, then varied, with a rest of 16 bars after every 9 sections of the busy tune.
- Position: seconds since the start of the phase on the day clock. So a pause and a reload go on at the right place, at the start of the bar.
- It fades to the next tune over 2 s, comes back over 1 s, and fades out over 0.5 s when it stops.
- It stops while the factory stands (day end, waiting for "Go on") and when no snapshot came for 2 s.
- The music runs on its own time once started. The day clock only ever falls a little behind it, and that is taken up at the next tune. A jump of the day clock itself (more than 4 s forward or any step back of more than 4 s between two readings, at rate 1; a new `day`) starts the music again at the right place. At any other cheat rate only the tune follows the clock.
- Notes are handed over 1 s ahead. After a gap longer than that the music starts again at a bar; a late note is never played.

## The audio context (`player.ts`)

- Made on the first tap or key on the page (capture phase, `pointerup`, `touchend`, `keydown`), or at once when `navigator.userActivation?.hasBeenActive` (a tap in the lobby counts). Every later tap checks it again.
- `navigator.audioSession.type = "ambient"` where it exists: the player's own music goes on, and an iPhone's silent switch is obeyed.
- Not running at a tap (iOS "interrupted" after a call, or "suspended"): `resume()`. Still not running, or `currentTime` standing still, at the next tap more than 0.5 s later: close it and make a new one.
- Nothing is started while `state` is not "running": the clock stands still then, and all of it would sound at once later.
- One noise buffer; the patches are baked one after another, loops last, and the baked buffers are kept for a next context with the same sample rate. An effect that is not baked yet is skipped.
- A tune that faded out, or was dropped, is disposed (`TunePlayer.dispose`).
- Hidden page (`visibilitychange`, `pagehide`): cut off the effects, the music and the loops at once (disconnect their buses), then `suspend()`. Shown: `resume()`, and music and loops start again as above. Every `statechange` back to "running" does the same, so music never goes on in the middle of a note.
- The shared switch off (`useSound()`): nothing is made; an existing context drops everything and is suspended. On again: resume.
- Any error while making or using the context: no sound, never a broken board.
- `prefers-reduced-motion` does not affect sound.

## In the game menu

The shared sound switch is only in the lobby. The in-game menu gets a section "Sound" with the same `SoundToggle`, so hours of music can be turned off without leaving.

## Tuning (`SOUND` in `src/tuning.ts`, d108)

| Name                               | Value                      | Basis |
| ---------------------------------- | -------------------------- | ----- |
| Music phase length (`arrange.ts`)  | 15% of the day, 3 to 5 min | d110  |
| `musicFadeSeconds`                 | 2                          | Ours  |
| `maxMachineVoices`                 | 6                          | Ours  |
| `maxEffectVoices`                  | 12                         | Ours  |
| `effectVolume`, `musicVolume`      | 0.6, 0.35                  | Ours  |
| `hearingTiles`                     | 14                         | Ours  |
| `stepTiles`                        | 3                          | Ours  |

## Tests

- `arrange.test.ts`: phases for days of 10, 30 and 60 minutes; the same day gives the same blocks; another day another order; no section twice in a row; rests come and are 16 bars; blocks join up and cover the phase.
- `tunes.test.ts`: every bar of every section parses; every note is a white key; the lead stays from C4 to F5; every note ends inside its section.
- `mixer.test.ts`: gaps, nearest first, own first, voice limits.
- `sources.test.ts`: voices never more than the limits, nearest kept, a voice stays, silent machines skipped.
- `player.test.ts` (fake context): nothing is made or played with the switch off or before a tap; hidden suspends and drops the music; shown resumes at a bar; an interrupted context is resumed and, when that fails, replaced; a context that throws breaks nothing.
- `director.test.ts`: every game-state, moving and digging trigger once; quiet time; `craftDone` against `pickUp`; own builds with the chunk change before and after the answer, during quiet time, refused, and place, remove, place on one tile.
- `sounds.session.test.ts`, a real session (`openTable`, `area/harness.ts`) with the owner and two guests, each page with its own director: a guest near another player hears their stroke, place, turn, remove, a tree fall and ore run out, each exactly once; the one who acts hears each exactly once; a guest out of hearing hears none; a full chunk, a reload of the owner's world, a reconnect and a walk back to a changed chunk are silent.
- Every name in `EFFECTS` and `LOOPS` has a trigger: the tests above note every name they heard, and one test in the session file drives the rest and compares with the lists.
- `board.test.tsx`: the board calls the hook's functions for each own action, note, open and close; the menu shows the switch.

## Done when

The tests pass, plus the full check in [README.md](README.md). A full day is played on the preview with sound on a phone and a desktop.

## Demo D8 script

1. A 60 s video with sound: morning tune, digging and building, a busy factory nearby, the last-minutes tune, day end.
2. The preview link, played by the owner with sound on.
3. The owner decides on the step 4 release.

## Out of scope

Separate volume sliders for music and effects. Upgrades (step 5, d100, d139). Sounds for another player's selling, crafting and inventory.
