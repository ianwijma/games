# Step 4: sound

One slice. Game only. Ends at demo D8 and the step 4 release (d111). Needs [3b-finish.md](3b-finish.md).

## Goal

Effect sounds for about everything in the game, plus the chiptune music of d110 (d139). Steps 1 to 3 are silent.

## Before code

No gate. Sounds are made in code (see Defaults), so no art or asset approval is needed. The owner judges them at D8.

## Scope

### Effects (d139)

| Group             | Sounds                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------ |
| Game state        | Day passed (quota hit), quota failed, game over, a new day starts, the price list appears        |
| Moving around     | Footsteps, quieter and slower on a phone's small speaker; a bump against water or a mountain     |
| Digging           | A hit per hand-mining stroke, a chop per stroke, a tree falling, ore running out on a tile       |
| Interacting       | Craft done, item moved, item highlighted, place, turn, remove, a refused action, sell in the pit |
| Machines near you | Mine running, belt hum, arm swing, smelter burning, crafter working, each one looped             |
| Interface         | Inventory open and close, chat message arrived, a player joined or left                          |

- Machine loops play only for machines within the view, louder when nearer, at most `maxMachineVoices` at once (the nearest win). A machine that is waiting or empty is silent.
- On guests, machine sounds follow the status that arrives in area payloads (2C, 3A), so they need no extra sync.
- Effects of other players (their digging, their placing) play only when they are within your chunk radius (the data a guest has, 2C).

#### Where each effect comes from

No new core event or message is needed. Everything is read from data a guest already has (1A, 2C). Anything that arrives as a full chunk, a restored cache or a replayed batch is silent. So is a restore, a full install of your own inventory area and a changed `worldEpoch`. The `inv` event no longer exists (2C) and is not a source.

| Effect                                              | Source on a guest                                                                                                                                                                                            |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Own actions, UI, game state                         | Local: your sent action and its verdict, a change in your own inventory area after it (2C), and the `day` and `craft` events (one sound per sequence number).                                                |
| Another player's stroke (mining, chopping, walking) | The snapshot (1A): their position, job kind and progress. One stroke is each time the progress wraps or a new job starts; one footstep per step distance. Played only if the player is in your chunk radius. |
| Another player's place or remove                    | An incremental area payload (2C) that adds or removes a building or changes a tile. The guest keeps the last chunk version it played per chunk and plays only for a higher version that is not a full chunk. |
| Ore running out, a tree falling                     | The same incremental payload: an ore tile that became empty, a tree that became ground.                                                                                                                      |
| Machine loops                                       | Status in the area payload (3A), see above.                                                                                                                                                                  |

Chunks outside your radius are not delivered, so their effects are silent by construction.

### Music (d110)

- Chiptune style, made by us. Three tunes per day:
  - A morning tune for the first `clamp(15% of day, 3, 5)` minutes.
  - A busy tune in the middle.
  - An upbeat, stressful tune for the last `clamp(15% of day, 3, 5)` minutes.
- Cross-fade over 2 s. Silent during the day-end sequence. The time used is the day clock, so a paused day pauses the music.

### Player

- Made in code with the Web Audio API (oscillators, noise and simple envelopes). No sound files, so no asset budget is used. If a sound turns out better as a file, use Opus within the budget of `docs/limitations.md`.
- Use the shared sound toggle (`useSound()` from `@games/react`); play nothing while it is off. Music and effects share the toggle. The audio context starts on the first tap (browser rule), as Boxed In does.
- `prefers-reduced-motion` does not affect sound.

## Out of scope

Separate volume sliders for music and effects. Upgrades (step 5, d100, d139).

## Tuning (d108, in `src/tuning.ts`)

| Name                          | Value                      | Basis |
| ----------------------------- | -------------------------- | ----- |
| Music phase length            | 15% of the day, 3 to 5 min | d110  |
| `musicFadeSeconds`            | 2                          | Ours  |
| `maxMachineVoices`            | 6                          | Ours  |
| `effectVolume`, `musicVolume` | 0.6, 0.35                  | Ours  |

## Tests

- Music phase for day lengths 10, 30 and 60 minutes, and that a paused day pauses it.
- Nothing plays while the toggle is off (a unit test of the player wrapper).
- Machine voices: never more than `maxMachineVoices`, the nearest are kept, silent machines are skipped.
- Remote effects: a guest near another player hears their stroke (from snapshots) and their placement (from an incremental payload); a guest outside the radius hears neither. A full chunk, a restored cache and a replayed batch stay silent.
- Every effect in the table has a trigger (a test that walks the list against the event and action names).

## Done when

The tests pass, plus the full check in [README.md](README.md). A full day is played on the preview with sound on a phone and a desktop.

## Demo D8 script

1. A 60 s video with sound: morning tune, digging and building, a busy factory nearby, the last-minutes tune, day end.
2. The preview link, played by the owner with sound on.
3. The owner decides on the step 4 release.

## Defaults

- Effects and music in code, not files.
- One toggle for both, as today.
- Footsteps on, at low volume.
