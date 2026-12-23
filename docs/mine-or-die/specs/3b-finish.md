# Slice 3B: finish

Step 3, last slice. Game only. Ends at demo D7 and the step 3 release (d111). Needs [3a-full-chain.md](3a-full-chain.md). Next: [4-sound.md](4-sound.md).

Rewritten in the 3B design pass (2026-12-23) against the code of 3A (game version 17). Paths are in `games/mine-or-die/src/`.

## Goal

Tools, planting trees, and the last polish before step 3 goes public. The game stays silent; sound is step 4 (d139).

Gate G5 (tool and sapling art, d109) is approved: decisions 290 to 293, images `g5-*.webp` in [../mockups/README.md](../mockups/README.md).

## Items

| Item      | Made from                | By hand | Stack | Pit value |
| --------- | ------------------------ | ------- | ----- | --------- |
| `axe`     | 2 planks + 1 iron plate  | 0.5 s   | 1     | none      |
| `pickaxe` | 2 planks + 2 iron plates | 0.5 s   | 1     | none      |

- Both ids go at the end of `ITEM_IDS`; both recipes in `RECIPE_LIST` right after `plank` (so they sit near the top of the crafting view), hand only (no `machine`). The wire uses indexes into both lists.
- `stackSize(item)` returns 1 for the two tools and 20 for the rest. The two direct reads of `TUNING.stackSize` in `area/guest.ts`: `validSlots` must use `stackSize(slot.item)`; `validMachine` may stay (no recipe takes or makes a tool).
- Tools travel like every item: belts, arms, chests (one a slot), the pit (worth nothing, d156).
- Icons: `drawItem` in `art/icons.ts`. The new sapling icon (d292) replaces the old one everywhere an item icon is drawn.

## Tools (d74, d85, d104)

**Changed by d344 to d349 (game version 19):** the axe and the pickaxe are upgrades of the character, not items in a slot. Everyone starts with a dull copper one of each at bare-hands speed. The crafted iron one needs no room, speeds the job by `toolSpeed` and is drawn in the hand. Items `axe` and `pickaxe` remain in buildings; taking one gives the upgrade. The rules are in `upgrades.ts`, a version 18 save is migrated in `saves.ts` (fixture `test/saves/tools.json`). The bullets below describe version 18 where they speak of slots.

- A tool anywhere in the 15 slots works. No selecting, no wear.
- `Job.left` keeps counting the work of bare hands. `runJob` takes `toolSpeed` off it a tick when the worker carries the tool of that job kind, else 1; the job ends at 0 or below. So a tool that arrives or leaves in the middle of a job counts from the next tick, the progress in the snapshot (`1 - left / jobTicks`) stays right, and `Job` and the save do not change. `toolSpeed` is a whole number.
- Result: chopping takes 17 ticks instead of 33, one ore 30 instead of 60.
- Bots run the same code: a bot that carries a tool is faster. Crafting speed never changes (d85).

### How a tool shows that it works (d294)

1. The progress bar fills twice as fast (follows from the rule).
2. The figure swings twice as fast. New snapshot bit `FLAG_TOOL = 32` in the row's `f`, set only while a job runs with its tool, so every player sees it. `modeOfRow` ignores it. The snapshot hook gets no world, only the scratch: `Scratch` becomes `{ tools: Set<string> }`, the ids of the seats and bots whose last `runJob` used a tool and whose job still runs. `stepRound` gets the scratch and fills it anew each tick; `snapshotOf(head, scratch?)` reads it.
3. The tip that shows an item's name gets a line: axe "Chops 2x faster", pickaxe "Mines 2x faster", sapling "Tap the ground to plant".

Bare hands keep the approved swing (d173), which already shows a pick and an axe.

## Planting (d15, d26)

Saplings come from trees: a felled tree gives one 80% of the time (`saplingChance`, built in 1A). No other source is needed.

### Data

| Where             | Field                     | Values                                                                                        |
| ----------------- | ------------------------- | --------------------------------------------------------------------------------------------- |
| World and save    | `ChunkDelta.trees[index]` | 0 cut, 1 full tree, 2 young tree                                                              |
| World and save    | `ChunkDelta.grow[index]`  | ticks of play left, 1 or more; there exactly when `trees[index]` is 2                         |
| Chunk on the wire | `tr[index]`               | 0 cut, 1 full, 2 young stage one (sprout), 3 young stage two. The page keeps these in `trees` |

- `grow` is host truth and never goes on the wire. The encoder turns 2 into 2 or 3 from `grow`: stage two starts when half of the time or less is left. So a chunk changes three times in a tree's life, not every tick.
- `WorldTile` keeps `tree` (a full tree, choppable) and gains `young: 0 | 1 | 2` (none, stage one, stage two). One shared helper in `world.ts`, `youngStage(delta, index)`, is the only place that reads the stage: value 3 is stage two; value 2 is stage two when `grow` has the tile at half or less, else stage one (a page has no `grow`). `tileAt`, `client/terrain.ts` and the encoder all use it.
- Places that read trees and must handle young ones: `tileAt`, `walkable`, `blockedBits`, `encodeContent`, `VALID.tr`, `deltaFrom`, `pruneChunk` (add `grow`), `readTileOf` (a young tree is a tree on the overview), `saves.ts`, `build.ts` and `client/builder.ts` (no building on it), `client/terrain.ts`, `client/chunkcache.ts`, `client/standing.ts`, `testing.ts`. Search for more.
- The tree signature in `client/chunkcache.ts` is a plain sum, so two changes can cancel out and leave an old picture. Make it depend on the order: `tree = (Math.imul(tree, 31) + i * 4 + v + 1) | 0`.
- The cheat "refill" empties `taken`, which would put ore under a planted tree: it keeps `taken` on tiles where `trees` is 1 or 2.
- Conifer or leafy comes from the tile's position (`H(x, y, 10)` in `standing.ts`), not from the state. The young tree uses the same test (`th > 0.35` is a conifer), the same jitter and no size factor, so it always grows into its own kind.

### The action

`{ type: "plant"; slot: number; x: number; y: number }`, phase "day" only: add it to `parse.ts` (like the other tile actions) and to `PHASE_TAKES.day` in `act.ts`. New file `plant.ts` holds `plant(head, world, actor, p, action)`, which checks the slot first, and a pure `plantProblem(world, who, bodies, x, y): string | null` for the rest. Only the host calls them. The order:

| Check                                                                                                                          | Refusal (`M`)                                |
| ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| The slot is empty / holds something else                                                                                       | `nothingInSlot` / `slotChanged`              |
| Tile further than `buildReachTiles` (6)                                                                                        | `tooFar`                                     |
| Off the map, the pit, a building, water, mountain, a tree, a young tree, or ore left in the tile                               | `cannotPlantThere` "You cannot plant there." |
| A player's box overlaps the tile (seated, unassigned character or bot: the `standsOn` of `build.ts`, moved so both can use it) | `playerInTheWay`                             |
| It would shut someone in (below)                                                                                               | `shutsIn` "That would shut someone in."      |

- Then: one sapling off the slot (not with cheat `free`), `trees[index] = 2`, `grow[index] = GROW_TICKS`, `overview.touch`, `countAction`.
- Ore left in a tile refuses, because a tap there means mining and the ore would hide the tree. An emptied ore tile and a stump are fine.
- Two players on one tile in the same tick: actions run one after the other. The first one plants, the second is refused and keeps the sapling. Planting against building works the same.
- `work` on a young tree is refused with `stillGrowing` "This tree is still growing." `work` looks for a young tree first, on tiles within 6 tiles, and only then checks its own reach of 2.5. Past 6 tiles it says `tooFar` without reading the tile, so a far tile still never makes the host build a chunk.

### Nobody is shut in

A young tree blocks walking and building like a full tree; the fence shows it (d293). It cannot be removed before it is full, so:

- **At planting:** treat the tile as blocked, then flood from each of its open side neighbours (4 directions, `isBlocked`), stopping at `TUNING.shutInTiles` (40) tiles. A flood that ends before that and holds the tile under someone's centre (same bodies as above) refuses the planting. At most 200 tiles are read, only on this action. First flood once from the tile itself while it is still open: when that already ends before 40 tiles, the pocket was closed before, and this rule refuses nothing.
- **At joining:** `freeSpawn` today looks only at the other seats. It becomes `freeSpawn(head, world: WorldView)`, the world required, for its three callers: `joinPlayer`, `assignCharacter` (`characters.ts`) and `rejoinState` (`saves.ts`, where the state itself is the view). A spot counts when it passes three tests: `boxFree`, not in a pocket smaller than `shutInTiles`, and `SPAWN_CLEAR` from every seat. The order:
  1. The 20 spots, all three tests.
  2. Tile middles on square rings around the pit centre, 2 to 32 tiles out, each ring in a fixed order: all three tests; then the same rings without `SPAWN_CLEAR`; then with `boxFree` alone.
  3. Nothing at all: `spawnOf(side, seats.length)`, as today.

  This also fixes a new player who appears inside a mine.
- A mine or arm that closes the last gap is not refused: anyone can take it away by hand, as today.

### Growth

- `stepGrowth(world)` runs once in `stepClock`, right before `stepFactory`: every `grow` entry goes down by one; at 0 the entry goes and `trees[index]` becomes 1. It skips chunks without `grow`, and it must run before the early return in `stepFactory` can matter.
- Growth counts only when the factory advances. It never reads or compares a world tick (`world.area.ticks`, `stamp`, the round's tick): those also run while the day stands still, and start again after a reload. Nor `head.dayTick`: the "dayEnd" cheat jumps it and each day resets it.
- `grow` is written into every copy without extra work (`dataOf` clones the chunks): the full save, and the recovery copy that 2C writes every 3 seconds (up to 15 on a huge world). Reading needs work: `chunkOf` in `saves.ts` builds a chunk from the fields it knows, so it must read `grow` and accept `trees` 2. A copy it refuses is skipped without an error and an older full save loads instead, so a mistake here does not show.
- A reload goes on from the copy. The whole world goes back to it: a tree planted after the copy is gone, and its sapling is back in the inventory. The time never starts again at the full 3 minutes.
- What follows from running in `stepClock`:

| Situation                                           | Growth                                                |
| --------------------------------------------------- | ----------------------------------------------------- |
| Day end (phase "shift", "over")                     | Stands still, goes on the next day with the same rest |
| Owner away, room paused, "Go on" slip, cheat rate 0 | Stands still                                          |
| Cheat time rate 2 to 10                             | That many times faster                                |
| Nobody near, chunk not on any page                  | Grows: the owner's device steps every chunk           |
| A guest comes back to a chunk                       | The next version of the chunk shows the current stage |
| Save and load                                       | `grow` is saved, the rest stays                       |

### On the page

- Held sapling, sheet closed, no building ghost: a tap sends `plant` with the held slot for the picked tile, but only when `actionFor` gives nothing, no building covers the tile (a belt counts as ground in `pickAt`) and it is not the pit. Other targets keep their meaning (ore and trees: work; pit: sell; machine: panel; a player: their items). On water and rock the host's refusal tells the player why.
- Ore without a pebble in its picture is still ore: `actionFor` answers with `work`, so nothing is planted.
- One `plant` per tile may be on its way: a second tap on the same tile before the answer is ignored.
- The host decides; there is no prediction. A refusal shows as the usual note.
- `actionFor` gives `work` for a young tree too, so the player reads `stillGrowing`.
- Drawing: `Sprites.youngTree(kind, stage)` (built with the G5 art). `Sprites.sapling()` has no user and goes. Pick kind stays "tree"; it is `tall` like a tree. A cut planted tree leaves a stump: `stump` is `changed === 0`, no longer tied to the generated tree.

## A blocked smelter says so (d299)

Case: ore and coal 1:1 on a belt that ends at the smelter's arm. The coal slot fills up (20), coal lies at the front of the belt, the ore behind it cannot come through, and the smelter stops without a word.

- Three new machine statuses, at the end of `MACHINE_STATUS`: `muchcoal`, `muchore` (iron or copper ore), `muchstone`. Labels and panel text: "Too much coal", "Too much ore", "Too much stone". Smelters only.
- New file `jam.ts`. The blocker, read from the world as it is now, needs all of this:
  1. `machineStatus` is `idle` (then coal can block) or `nofuel` (then the recipe's input can block). "Full", "No recipe" and "working" stay as they are.
  2. An arm faces the smelter, and the belt or splitter behind it holds a front item that stands (a belt: `frontAtEnd`; a splitter: ready to go on) and that the smelter has no room for: coal in the first case, the recipe's input in the second.
  3. No arm that faces the smelter holds an item or has one behind it that it may take (`armWants`).
  4. An item the smelter is missing (an input below what one craft needs; coal when it is `nofuel`) really is stuck behind the blocker: it is on that same belt piece, or on a piece upstream of it. Upstream means the belts that feed it, and what feeds those, at most 64 pieces. A splitter on the way counts, and the search goes on past it, only when its own front item stands; otherwise its items may leave by another way.
- In every other case, and whenever it is not certain, the old text stays ("No coal", "Waiting for iron ore"): it names what is missing. So two separate belts never give the label: coal used up beside a full ore belt says "No coal", ore used up beside a full coal belt says "Waiting for iron ore". The same goes for a belt that holds only the wrong item.
- No flicker: the label shows once the blocker was there at every look for `TUNING.jamTicks` (60 ticks, 2 s) of the belts' own clock (`world.beltTick`, so a pause does not count). What was seen is kept per building id in `world.area`, not saved: after a reload the label is back after those 2 s. Two limits, both in host ticks (`world.area.ticks`, which goes up by one a tick at every cheat rate), so that one missed look does not end it:
  - A look without the blocker, while the smelter still is `idle` or `nofuel`, changes nothing as long as the blocker was seen at most 10 host ticks ago (a chunk is looked at every 7). A splitter's front item that moves for a moment does not make the label flicker. After that, or as soon as the smelter works, is full or has no recipe, the label goes: at most half a second after a player clears the belt.
  - Two looks up to 60 host ticks apart belong together (a guest's stream that stalls for a second or two); further apart they start again, so someone who comes back to a chunk does not see the label at once.
- One function, `shownStatus(world, b, m)`, gives the status for the chunk picture (`area/chunk.ts`) and for an opened machine (`area/host.ts`), so the label and the panel say the same. `machineStatus` stays pure and unchanged.
- Nothing moves or removes an item. When a player takes the coal off the belt or out of the slot, the label goes.

Also here, from the 3A review: when the day ends while another player's items are open or wanted, the page sends `closeInv`, so the host stops streaming them.

After the smoother belts (PR #43) are in develop: under the "reconnecting" and "waiting" overlays the belt surface keeps sliding while its items stand (`client/clock.ts`: the rate stays 1). Any such overlay counts as standing still, for the surface too, with a test.

## Version and saves (d295)

- Game version 18. `PROTOCOL_VERSION` and `GENERATOR_VERSION` stay. Nothing for the relay: no relay-first release.
- A version 17 save needs no change (`grow` is optional, old `trees` hold 0 or 1); `migrate` passes 17 through and says so. Versions 15 and 16 go through their steps as before.
- Load checks: `trees` 0, 1 or 2; `grow` a whole number from 1 to 1,000,000 (not bound to today's `treeGrowMinutes`, so retuning never breaks a save); `grow` and `trees = 2` come in pairs, and never on a tile with a building's origin.
- `test/saves/step3.json` already is the version 17 fixture: it stays byte for byte as 3A made it. Its tests in `saves.machine.test.ts` say 17 instead of `game.version`, and "is what buildStep3 makes" compares with `gameVersion: 17` put over the built save, which proves that a 17 save needs no change. `buildStep3` stays for that and for the "same run as no save" test; its printer in `saves.print.test.ts` goes, so nobody prints a version 18 file over it.
- New `buildStep3b` with its printer, and `test/saves/step3b.json`: a version 18 save with a young tree in each stage, a grown one, a cut one, an axe and a pickaxe. Step 4 loads it. The file is written with the Write tool from the printed text.
- All older fixtures still load.
- `game.ts` gets the "18:" history line.

## Bots and cheats

Only "refill" changes (see Data): bots look for `tile.tree`, which is a full tree; the give list takes all of `ITEM_IDS` (one per slot for a tool, by `stackSize`); the time rate speeds growth up. Check that "give" of a tool amount above 1 behaves.

## Tuning (d108)

| Name              | Value | Basis |
| ----------------- | ----- | ----- |
| `toolSpeed`       | 2     | Ours  |
| `treeGrowMinutes` | 3     | Ours  |
| `shutInTiles`     | 40    | Ours  |
| `jamTicks`        | 60    | Ours  |

## Polish

Every screen and building at 667 x 320, 844 x 390 and 390 x 844, as owner and guest, over one full day from bare hands to machine kits. Small things are fixed here; the rest is reported.

## Out of scope

Sound (step 4, d139). Upgrades and spending money (step 5). Digging up a young tree.

## Tests

- Tools: ticks for a tree and an ore with and without the tool, in the hotbar and in the sheet; the wrong tool does nothing; a tool that arrives mid-job; craft time unchanged; stack size 1 in inventory, chest, `moveSlot` and the guest's check; the snapshot bit on and off, for a seat and a bot, read through `game.snapshot` after a real `game.tick`.
- Planting: every refusal; both on one tile; plant against build; no building, walking or chopping on it; stage two at half; full after `GROW_TICKS`; frozen in "shift", on the slip and at rate 0; one day's end in the middle; save and load in the middle. The rig runs all 5,400 ticks; tests over the real session use the cheat time rate 10 or start from a world with a small `grow`.
- Shut in: the last of a ring around a player is refused, also for an unassigned character and a bot; the same ring around nobody is allowed; planting inside a pocket that was closed before is allowed. No start in a blocked spot or a closed pocket, for each of the three callers of `freeSpawn`, and one test per fallback step.
- Area: `tr` goes 2, 3, 1 on a guest's page, also for a guest who was away; a `tr` value of 4 is refused; `bl` marks the young tree.
- Picture: one tree going 2 to 3 while another goes 1 to 0 changes the chunk's tree signature.
- Refill cheat: ore under a planted tree does not come back, ore beside it does.
- Taps: with a sapling held, on ground, a stump, a belt, ore without a pebble, the pit, a full and a young tree.
- World ticks without the factory: many host ticks in "shift", on the slip and at rate 0 leave `grow` exactly as it was.
- A save with a young tree in each stage passes `loadSave` directly, with `grow` unchanged.
- Reload in the middle of growing, over the real session with a guest (`npm test` and `npm run test:async`; model: `area/lifetime.test.ts`, `restore.load` and `t.reload(0)`): the owner's page goes away without a last save, once in stage one and once in stage two. An older copy is taken before planting, and play goes on after the newer one. The expected `grow` is read from the copy's envelope, not from the live world. After the reload `grow` goes on from there, the guest's page shows the right stage again, and the tree is full after the ticks that were left, not later.
- The recovery copy itself (its code is in the newer 3A, so this test comes after the rebase; model: `saves.recovery.machine.test.ts` there): a full save before planting, then a recovery copy with a young tree in the real store. The load takes the copy, with its `grow`.
- Real session (`npm test` and `npm run test:async`): a guest plants, both pages show it grow, the guest chops it with an axe.
- Blocked smelter, on a guest's page over the real session (sync and async): ore and coal 1:1 on a belt end in "Too much coal", in the label and in the panel; the other way round "Too much ore", and "Too much stone" for bricks. It goes when a player clears the belt, and also when they empty the slot. It never shows while the smelter still gets work, on a belt that runs on past the arm, or when the output is full; it changes at most once on and once off in a run (no flicker); a pause does not bring it closer. No item count changes because of it. The label never shows, and the old text stays, with two separate belts and two arms where the coal or the ore belt is empty, with a belt that holds only the wrong item, and with one slow mine that feeds a brick smelter over many crafts. It does show with a second arm at an empty belt when the mixed belt is blocked, with the missing item many tiles upstream, and with a standing splitter in between; it does not show when that splitter still lets items go another way. Coming back to a chunk after 10 s starts the 2 s again, at the rates 1 and 10. The label stays without a break while ore waits behind a splitter whose other lane slowly feeds a second smelter, and through a gap of 45 host ticks between looks; it goes within 15 host ticks when the belt is cleared.
- Day end with another player's items open, and with them only wanted: the host stops sending them.
- Saves: all fixtures through `migrate` and on for a minute.

## Done when

The tests pass, plus the full check in [README.md](README.md). A full day from bare hands to machine kits is played without a blocker.

## Demo D7

1. A playtest of one full day on the preview.
2. A short video: an axe and a pickaxe speeding up the work, a sapling planted and grown.
3. The owner decides on the step 3 release.
