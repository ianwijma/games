# Step 4: sound

One slice, client only: no change to rules, saves, the wire or the game version. Ends at demo D8 and the step 4 release (d111). Follows [3b-finish.md](3b-finish.md).

## Goal

Effect sounds for about everything in the game, plus the chiptune music of d110 (d139). Steps 1 to 3 are silent.

## Files

All in `games/mine-or-die/src/client/sound/` unless named.

- `synth.ts`: layers of oscillators and noise on any audio context; `bake` makes a buffer of a patch.
- `effects.ts`: `EFFECTS`, `LOOPS` (machines) and their measured `LEVELS`.
- `tunes.ts`: the three tunes as data, bars to notes. `arrange.ts`: which tune when (`phaseAt`) and the order of sections of a day (`arrange`). `music.ts`: `playTune` hands notes to the context ahead of time.
- `player.ts`: the audio context's life, one-shots, loop voices, the music. The only file that owns a context.
- `mixer.ts`: pure. A frame's wishes in, what plays out (distance, gaps).
- `sources.ts`: pure. Which machines and belts near a point sound, and what changed in a chunk.
- `director.ts`: pure. Each frame's facts in, wishes, loops and music out. Holds all memory between frames.
- `useSounds.ts`: the hook the board uses. Makes player, director and mixer, listens for taps, visibility and chat.

`Board.tsx` has the hook, one `sounds.frame(...)` call at the end of the frame loop, `sounds.ui(name)` where the page itself acts, and `sounds.sent(action)` with `sounds.answered(action, outcome)` around every `handle.act`.

One additive change in the shared packages, for the chat sound: `RealtimeBoardProps.chat` also carries `messages` (`subscribe` and `getSnapshot` of the room's chat).

## Triggers

The owner's page and a guest's page use the same sources: both hold an area cache, and get events and snapshots. "Own" is at full volume; "at its place" falls with distance and pans.

### Game state

Read per frame from the head. The first frame and a `restored` frame only set the memory.

- `dayPassed`: `head.phase` goes from "day" to "shift".
- `dayFailed`: `head.phase` goes from "day" to "over".
- `newDay`: `head.phase` goes from "shift" to "day".
- `prices`: the price slip opens, 0.6 s later when a `newDay` just played.
- `gameOver`: the round goes from "playing" to "ended" while the board is up. The hook plays it directly, not through a frame, so no quiet time can swallow it. Not when the board comes up already ended.

### Moving

- `step`: every `stepTiles` (3, one stride of the drawn walk) a drawn player moved. A move of more than 2 tiles in a frame only sets the memory. Everyone, at their place. The memory is by player id: a seat number moves when someone leaves.
- `bump`: own. The stick or keys push, the predicted position stood still for 120 ms, and the tile ahead in the pushed direction is water or a mountain. Once; again only after you moved, and at most each second.

### Digging

- `mineHit`, `chopHit`: a player at work, at the moment the drawn swing enters its strike (frame 2), while the day runs and the factory is not paused. With a tool (`tool`, `FLAG_TOOL`) the drawn swing runs twice as fast, so the strikes do too, a little softer.
- `treeFall`: a live chunk change (below): a tile that had a full tree has none, at its place.
- `oreOut`: a live chunk change: a mine's status became "empty"; or `ore` of a tile went from something to nothing and no mine covers the tile (dug out by hand, which takes minutes).
- `pickUp`: own `gain` event of an ore, wood or a sapling: what work gives.
- `craftDone`: own `gain` event of anything else, a tool too: no recipe gives those three. A craft whose output goes on to a later group gives no `gain` and is silent.

### Trees (3B)

- `plant`: own: the `plant` action is accepted. Others: a live chunk change makes a young tree where there was none.
- `treeGrown`: a live chunk change: a young tree became a full tree. Only within hearing, as every chunk change. The step from the first to the second stage is silent.

### Building and items

- `place`, `remove`, `turn`: own: the action is accepted. Others: a live chunk change adds or removes a building, or changes its `rot`. A changed kind counts as `place`.
- `turn` also: own, R or the Turn button with a building in hand.
- `moveItem`: own `move`, `machinePut`, `machineTake`, `grab` accepted. `sell`: own `sell` accepted.
- `select`: a tap on a slot that sends nothing; and accepted: a recipe picked, a mine's ore picked, a craft queued or cancelled, a vote.
- `refused`: any note that says no: a refused action, a `note` event, or a refusal of the page itself.

**Own and chunk change, once.** Your own accepted build and the chunk change it causes are two reports of one thing, and the chunk change often comes first. The answer is what plays, always; the chunk change of your own build never does. When a `place`, `remove` or `plant` is sent, its anchor tile is noted. A chunk change on a noted tile takes one note away and is silent, also in quiet time. A refused or cancelled action takes its note away; a note nobody took is dropped 5 s after the answer. A `place` that turns a belt (`GhostTile.over` is "turn") plays `turn`, and `confirmBuild` says so.

### Machines

- `jam`: a live chunk change: a smelter's status became `muchcoal`, `muchore` or `muchstone`, so its label ("Too much coal" and so on) appears. Soft, at its place, and at most once per 30 s for one smelter. The other labels are silent.
- Loops: `mine` status "working"; `smelter` and `crafter` status "working"; `arm` mode 1 (moving); `belt` a tile whose run has a moving item on it.
- Looked up 4 times a second, only in the chunks within `hearingTiles` of you, from lists that are made again only when a chunk's version changed. Belts: the tiles within 6 of you.
- While the factory stands (`factoryRate` is 0: the day is over, the world waits for "Go on", the owner is away, or a connection overlay shows) there are no loops. The same when no snapshot came for 2 s.

### Interface

- `open`, `close`: the number of open things goes up or down: the sheet, a machine panel (with the sheet: one), another player's items, the menu, the overview, a building's options. Not when the day ends or starts.
- `chat`: `chat.messages` has a new last line of someone else, with `at` later than `serverNow()` was when the board came up.
- `joined`, `left`: a player id that is new in, or gone from, `head.seats`. Not your own.

## Live chunk changes

A chunk change makes sound only when it is news, not when the page catches up.

- `InstalledChunk.whole` is a number that is new for every full install and carried on by diffs. A full chunk, a restored cache, a new stream after a reset and a renumbered version therefore never look like a diff. This is page memory, not wire.
- The director keeps, for the chunks within `hearingTiles`, the last content it saw. It compares only when `whole` is the same and the version moved.
- A chunk is listened to only after it was within hearing for 2 s: walking back to a chunk brings one diff with everything that happened there.
- Many changes in one diff are normal: a line of belts comes a few at a time. The mixer plays the nearest of each effect.

**Quiet time.** After any of these, snapshots, chunks and events only set the memory for 3 s, and nothing they say plays: the board coming up, a `restored` frame, another cache, `cache.resets` moving, the page shown again after being hidden, a gap of more than 1 s between frames, the first snapshot after 2 s without one, "Go on", and a jump of your own position by more than 8 tiles. Own taps and answers still sound. The day's end and start still sound after "Go on" and a jump.

## Limits

- Volume at distance d: `(1 - d / hearingTiles)^1.5`; pan `dx / hearingTiles * 0.7`. The listener is your drawn position, or the camera when you have no seat.
- Per effect at most one per gap (default 60 ms, `step` 90, `place`, `remove` and `turn` 80), own and others counted apart. In one frame your own comes first, then the nearest.
- At most `maxEffectVoices` at once. Your own and the game state's sounds may always start: the oldest place sound is cut (10 ms fade).
- Loops: at most `maxMachineVoices`, at most 2 of one kind and 1 of belts, nearest first. A voice stays with its machine while it is among the nearest. Fade 0.3 s. Each machine starts at another point of the loop and at a pitch up to 3% up or down (from its tile), so two never beat against each other.
- Every effect and loop is baked into a buffer once per context, so a sound costs one buffer source, one gain and one panner.
- A limiter sits before the speaker.

## Music (d110, d311)

- The tune is `phaseAt(dayMinutes, elapsed)`, with elapsed = day length less the snapshot's `left`: the morning and the last tune 15% of the day each, 3 to 5 minutes, the busy tune between them.
- The order of sections is `arrange(tune, day, ...)`: as written first, then varied, with a rest of 16 bars after every 9 sections of the busy tune.
- Position: seconds since the start of the phase on the day clock. So a pause and a reload go on at the right place, at the start of the bar.
- It never stops or starts with a cut (d321). It fades to the next tune over 4 s, comes in over 3 s, and fades out over 2 s when the factory stands or the day ends. A jump or a long gap cross-fades over 1.5 s.
- A rest fades in and out over 5 s, on its louder side: the lead, arpeggio and drums go to nothing before it, the bass to its soft level (or nothing), and they come back after it (`levelsOf`). The line follows from the blocks alone, so music that starts halfway a fade starts at that level.
- A tune that fades out is handed its notes up to the end of the fade.
- It stops while the factory stands and when no snapshot came for 2 s.
- The music runs on its own time once started. The day clock only ever falls a little behind it, and that is taken up at the next tune. A jump of the day clock itself (more than 4 s between two readings, at rate 1; a new `day`) starts the music again at the right place. At any other cheat rate only the tune follows the clock.
- Notes are handed over 1 s ahead. After a gap longer than that the music starts again at a bar; a late note is never played.

## The audio context

- Made on the first tap or key on the page (capture phase, `pointerup`, `touchend`, `keydown`), or at once when `navigator.userActivation?.hasBeenActive` (a tap in the lobby counts). Every later tap checks it again.
- `navigator.audioSession.type = "ambient"` where it exists: the player's own music goes on, and an iPhone's silent switch is obeyed.
- Not running at a tap (iOS "interrupted" after a call, or "suspended"): `resume()`. Still not running, or `currentTime` standing still, at the next tap more than 0.5 s later: close it and make a new one.
- Nothing is started while `state` is not "running": the clock stands still then, and all of it would sound at once later.
- One noise buffer; the patches are baked one after another, loops last, and kept for a next context with the same sample rate. An effect that is not baked yet is skipped.
- Hidden page: the effects and the loops are cut at once, the music fades over 1 s, then `suspend()`. Shown: `resume()`, and music and loops start again as above. Every `statechange` back to "running" does the same, so music never goes on in the middle of a note. Back within the fade: the music comes up again from where it is.
- The shared switch off (`useSound()`): nothing is made; an existing context does the same as for a hidden page. On again: resume. Leaving the game fades the music over 1 s, then closes the context.
- Any error while making or using the context: no sound, never a broken board.
- `prefers-reduced-motion` does not affect sound.

## In the game menu

The shared sound switch is only in the lobby. The in-game menu gets a section "Sound" with the same `SoundToggle`, so hours of music can be turned off without leaving.

## Tuning (`SOUND` in `src/tuning.ts`, d108)

`musicFadeSeconds` 4, `musicInSeconds` 3, `musicOutSeconds` 2, `musicRestFadeSeconds` 5, `musicAgainSeconds` 1.5, `musicQuietSeconds` 1, `maxMachineVoices` 6, `maxEffectVoices` 12, `effectVolume` 0.6, `musicVolume` 0.35, `hearingTiles` 14, `stepTiles` 3. All ours. The music phases are d110's.

## Tests

- `arrange.test.ts`: phases for days of 10, 30 and 60 minutes; the same day gives the same blocks; another day another order; no section twice in a row; rests come and are 16 bars; blocks join up and cover the phase.
- `tunes.test.ts`: every bar of every section parses; every note is a white key; the lead stays from C4 to F5; every note ends inside its section.
- `mixer.test.ts`: gaps, nearest first, own first.
- `sources.test.ts`: voices never more than the limits, nearest kept, a voice stays, silent machines skipped, what changed in a chunk.
- `player.test.ts` (fake context): nothing is made or played with the switch off or before a tap; hidden suspends and drops the music; shown resumes at a bar; an interrupted context is resumed and, when that fails, replaced; a context that throws breaks nothing.
- `director.test.ts`: every trigger once; quiet time; own builds with the chunk change before and after the answer, during quiet time, refused, and place, remove, place on one tile.
- `sounds.session.test.ts`, a real session with the owner and two guests, each page with its own director: a guest near another player hears their stroke, place, turn, remove, plant, a tree fall and ore run out, each exactly once; the one who acts hears each exactly once; a guest out of hearing hears none; a full chunk, a reload of the owner's world, a reconnect and a walk back to a changed chunk are silent. Every name in `EFFECTS` and `LOOPS` is heard, but `gameOver`, which `useSounds.test.tsx` covers.
- `board.test.tsx`: the board calls the hook's functions for each own action, note, open and close; the menu shows the switch.

## Done when

The tests pass, plus the full check in [README.md](README.md). A full day is played on the preview with sound on a phone and a desktop.

## Demo D8 script

1. A 60 s video with sound: morning tune, digging and building, a busy factory nearby, the last-minutes tune, day end.
2. The preview link, played by the owner with sound on.
3. The owner decides on the step 4 release.

## Out of scope

Separate volume sliders for music and effects. Upgrades (step 5, d100, d139). Sounds for another player's selling, crafting and inventory.
