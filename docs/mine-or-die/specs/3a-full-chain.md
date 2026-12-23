# Slice 3A: full chain

Step 3, first slice. Game only. Ends at demo D6. Built on [2c-stream-scale.md](2c-stream-scale.md) (machines sync through area payloads). Rewritten in the 3A design pass against the code; it replaces the earlier text, which predates 1C and 2C.

## Goal

The whole recipe tree of [../recipes.md](../recipes.md): smelters and crafters in tiers, machine slots with a recipe picker, every recipe by hand too, and the three price modes.

Already built in 1C: the arm (d207, d209) and the 1x2 splitter (d214). The chest is d191. This slice changes the arm only where it meets a machine.

## Gate G4: approved (d269 to d272)

| What           | Chosen                                                                        |
| -------------- | ----------------------------------------------------------------------------- |
| Smelter        | Brick kiln                                                                    |
| Crafter tiers  | One body, 1, 2 or 3 gantries for tier I, II, III                              |
| Machine panel  | Machine above the player's items                                              |
| Recipe list    | Rows                                                                          |
| Machine output | Only by arm or by hand: no chute, no output caret, no "No valid output" label |

## Buildings

| Kind        | Size  | Inputs | Fuel | Speed | Makes   | Cost, by hand                      | Hand time |
| ----------- | ----- | ------ | ---- | ----- | ------- | ---------------------------------- | --------- |
| `smelter`   | 2 x 2 | 1      | yes  | 1     | smelter | 10 brick (d76)                     | 2 s       |
| `crafter-1` | 3 x 3 | 1      | no   | 0.5   | crafter | 10 brick + 5 gear + 5 wire (d76)   | 2 s       |
| `crafter-2` | 3 x 3 | 2      | no   | 0.75  | crafter | 1 `crafter-1` + 5 motor + 10 brick | 2 s       |
| `crafter-3` | 3 x 3 | 3      | no   | 1.25  | crafter | 1 `crafter-2` + 2 machine-kit      | 2 s       |

All have one output slot, block walking (d159), and are carried as items of their own name (d134). Names shown: Smelter, Crafter I, Crafter II, Crafter III. They may stand on ore (like a chest).

## Recipes

| Recipe         | In                          | Out | Time (s) | Machine | By hand     |
| -------------- | --------------------------- | --- | -------- | ------- | ----------- |
| `iron-plate`   | 1 iron-ore                  | 1   | 3.2      | smelter | plus 1 coal |
| `copper-plate` | 1 copper-ore                | 1   | 3.2      | smelter | plus 1 coal |
| `brick`        | 2 stone                     | 1   | 3.2      | smelter | plus 1 coal |
| `plank`        | 1 wood                      | 2   | 0.5      | crafter | same        |
| `gear`         | 1 iron-plate                | 1   | 0.5      | crafter | same        |
| `wire`         | 1 copper-plate              | 2   | 0.5      | crafter | same        |
| `crate`        | 1 plank + 1 iron-plate      | 1   | 0.5      | crafter | same        |
| `motor`        | 1 gear + 2 wire             | 1   | 2        | crafter | same        |
| `machine-kit`  | 1 crate + 1 motor + 1 brick | 1   | 10       | crafter | same        |
| buildings      | their costs                 | 1   | as today | no      | hand only   |

A machine lists the recipes it makes (`smelter` or `crafter`) whose inputs fit its input slots. Gear stays 1 plate and the arm keeps its 1C cost. New pit values: copper-plate 400, brick 300, wire 1000, crate 1200, motor 4000, machine-kit 12000. The new buildings have none.

`ITEM_IDS`: append the new items. `RECIPE_LIST`: reorder to materials first (table order above), then belt, mine, chest, splitter, arm, smelter, crafters: this is the crafting list's order. Its index is only on the wire and the version bump separates old pages.

## Rules

### Tables

- `KindInfo.size` becomes `1 | 2 | 3`; `tilesOf` loops; `buildingAt` searches back up to 2 tiles and checks the found building's size. `MINE_SIZE` stays for ore only.
- `KindInfo.machine` (it has an output of its own) is renamed `pushes`: mine and arm.
- New `KindInfo.works?: { makes: "smelter" | "crafter"; inputs: 1 | 2 | 3; fuel?: true; speed: number }`. `ins` and `outs` of these kinds are empty, so belts and mines never feed them. `caretsOf` gives a kind with `works` one orange input caret in the middle of each side (d212; a 2 x 2 uses the tile a mine's output would) and no output caret (d273).
- `HoldsMap` gains `"machine"`. Every list named in "Where a kind is listed" below is extended.

### State

`ChunkDelta.machine: Record<index, MachineState>`:

```ts
interface MachineState {
  r?: RecipeId; // the chosen recipe
  in: number[]; // items in each input slot; the item is the recipe's input at that index
  f?: number; // coal in the fuel slot (smelter)
  b?: number; // ticks of work left in the burning coal
  out: number; // items in the output slot (the recipe's output)
  w?: 1; // a craft is in progress; its inputs have left the slots
  t: number; // ticks of progress of that craft
}
```

Counts are enough, because a slot can only hold what the recipe says and a recipe change empties the slots. A slot holds at most 20.

### `accepts`

`accepts(b, rec, slot, item)` returns the room for that item (0: refused). One function for hand and arm. Slot numbers: 0, 1, 2 inputs, 3 fuel, 4 output.

| Slot  | Takes                                   |
| ----- | --------------------------------------- |
| Input | the chosen recipe's input at that index |
| Fuel  | coal, also with no recipe chosen        |
| Out   | nothing; it can only be taken from      |

### Cycle (`stepMachine`), once per factory tick

1. No recipe: nothing.
2. No craft in progress: start when every input is there, the output fits (`out + n <= 20`) and, for a smelter, `b > 0` or `f > 0`. The inputs leave the slots, `w = 1`, `t = 0`.
3. A craft in progress, also one started this tick: a smelter with `b = 0` takes one coal (`f - 1`, `b = smelterCoalTicks`) or stands still without coal. Then `t + 1` and `b - 1`.
4. `t` reaches `ticksOf(seconds / speed)`: the output goes to `out`, `w` and `t` clear. The next craft starts on the next tick, so a machine that is never short makes one craft every `ticksOf(seconds / speed)` ticks exactly.

Coal burns only while a craft runs. Order in `stepFactory`: mines, machines, arms, belts. `machineStatus`: `working`, `idle` (waits for input), `full`, `nofuel`, `norecipe`. When inputs are missing, that is the status even if fuel is missing too.

### Arms and machines

- `takeOne` takes from the output slot of a machine only.
- Before it grabs, an arm facing a machine asks for an item the machine takes now. Otherwise it waits, idle.
  - From a chest (the first stack the machine takes) or another machine: an input below `armFillFactor` (2) crafts' worth, or fuel below `armFuelMax` (5).
  - From a belt or splitter (only the front item): as long as the slot has room, up to 20. The larger buffer keeps a belt that mixes ore and coal moving. A belt that keeps bringing more of one item than the machine uses does fill up in the end; that is the player's to solve.
- An arm that already holds an item drops it as long as the slot has room up to 20.
- In front of anything else, and with no target, the arm acts as in 1C (it grabs and holds). The pit and a mine give and take nothing (1C, d207).
- The target is looked up again at the drop. If it refuses, the arm keeps the item and tries each tick. An arm's held item is never lost or duplicated.
- `outputValid` of an arm is true in front of a machine; of a mine it is not (d210).

### By hand

Every action checks day phase and reach first: the nearest tile of the machine is within `buildReachTiles`.

| Action                                | Does                                                                                                                                                                                           |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `machinePut {x, y, from, item, slot}` | Moves `min(stack, room)` from inventory slot `from`. `item` must be what is there. Moving nothing is a refusal.                                                                                |
| `machineTake {x, y, slot}`            | Moves what fits of that slot (inputs, fuel or output) into the inventory. Moving nothing is a refusal.                                                                                         |
| `machineRecipe {x, y, recipe}`        | All or nothing. The input slots, the output slot and the inputs of the running craft go to the changer, or it is refused. `f` and `b` stay. Picking the recipe it already has changes nothing. |
| `openMachine {x, y, id}`, `closeInv`  | Opens and closes the slot stream (Sync). `id` is the building the page tapped; another building on that tile is refused.                                                                       |
| `remove`                              | As today, with all slots, the fuel and the inputs of the running craft, or refused. The burning buffer `b` is lost.                                                                            |
| `grab`                                | The slots and the fuel as far as they fit. The running craft goes on.                                                                                                                          |

`Holds` gets a second list, `running`, for the inputs of the craft in progress. Only `remove` reads it; `grab` never does, or the items would be there twice.

`x, y` is any tile of the machine. None of the first three counts as an action in the stats; placing, removing and grabbing count as today. Actions run one at a time on the host: the second of two takers finds the slot empty and is refused.

## Chests and mines by hand (d324 to d327)

Added after 3A. A chest and a mine use the machine's panel, stream and actions (`src/storage.ts`).

- **Opening** is as for a machine ("Screens"), with the same reach, "Too far away", Escape, E, day end and removal. With a building in hand, a tap on the picture of a machine, chest or mine above its own tiles opens it too when the ghost could not go there (d327). The hold menu stays.
- **Panel:** the chest's 3 slots, or one slot with the mine's held ore (named after its ore), above the player's items. No status, no recipe button.
- **Actions:** `openMachine`, `machinePut` (chest only; slots 0 to 2; empty takes, same merges, another swaps) and `machineTake` (a chest's slot, or slot 0 of a mine). Not counted as actions in the stats.
- **Stream:** `{k: "mc", id, x, y, s: {c, ore?}}` to the opener only, on change (by hand, arm or mine), at most every `invMinTicks`.
- No state, version or protocol change. An owner on an older build refuses a newer guest's tap on a chest ("That is not a machine.").

## Price modes (d129, d130)

`settings.priceMode: "fixed" | "random" | "demand"`, a locked world setting, default fixed. A config without it means fixed.

- `head.prices` stays the day's price list. The `day` event with `started` carries the new list; `applyDay` uses it instead of `fixedPrices()`.
- `world.market: { sold: Partial<Record<ItemId, number>>; stage: Partial<Record<ItemId, 0 | 1 | 2>> }` lives with the world (never on a page). `stage` absent means 3. `sold` counts today's priced items, by hand and by belt, in every mode, capped at `MONEY_MAX`.
- The day's prices are made in one function called by `setupRound` (day 1, with its `random`, drawn after the seed: `game.ts` relies on the seed being the first draw) and by `startDay`, which gets `ctx.random` from both its callers (`act.ts`, `tools/host.ts`).
- **Fixed:** `PIT_VALUES`.
- **Random:** in `PIT_VALUES` order, one factor per item, a whole number of thousandths 800 to 1200; price `max(1, floor((pit x f + 500) / 1000))`. Then from the highest step down, an item is capped at the cheapest, already capped, price of the next step. The step of each item is the "Step" column of `recipes.md`, a table next to `PIT_VALUES`.
- **Demand:** price `max(1, floor((pit x (3 + stage) + 3) / 6))`. At day start: (1) every stage rises by 1, to 3 at most; (2) the item sold most yesterday goes to stage 0, ties to the first in `PIT_VALUES` order, nobody when nothing was sold; then `sold` is cleared.
- The price slip at day start reads `head.prices`; the menu has no price list (d189). In random and demand the slip also shows the change against the pit value: an arrow and a percentage, never by colour alone.

## Sync

Nothing about a machine is in the head or the snapshot.

- **Chunk sections** (new, next to `mn`): `mc[idx] = [recipe index | -1, status]`, `am[idx] = [item index | -1, mode]` with mode 0 idle, 1 moving, 2 holding, and `cf[idx] = 1` for a full chest. `am`, `cf` and the damping below are built in 2C, not here; its final format wins over this text. This slice adds `mc` in the same way.
- A picture change must not make a diff every swing or craft. The busy picture (an arm moving, a machine working, a chest full) shows at once. It is left only when no encode has seen it for `pictureHoldTicks` (120, 4 s, in world ticks). An arm's item is held the same way: it changes when the shown item was not carried for that long. The last-seen ticks live with the owner's chunk record; a chunk encoded for the first time shows what is there.
- A page plays a moving arm's swing in a loop on `armClock` (`client/clock.ts`), offset by tile, and a holding arm waiting at the front with its item. Belts, arms and machines share one rate (`factoryRate`): all hold their pose at a day's end and while a loaded world waits for "Go on", and run on from there.
- **An opened machine** is an area piece to the opener only: `{k: "mc", id, x, y, s: {r, in, f, b, out, t, st} | null}`, on change, at most every `invMinTicks`. A seat has one thing open: a player's inventory or a machine; opening one replaces the other. It closes (`s: null`) out of reach or when that building id is gone.
- The page keeps the id it wants (`wantMachine`, like `wantReport`) and ignores a piece for any other, so one still on its way after Close opens nothing. When the area resets (`cache.resets`: a new owner run, a rejoin) it sends `openMachine` again, or `openInv` for another player's items it has open. `areaReset` on the owner clears what was last sent.
- A slot's contents reach nobody but the opener.
- No core or protocol change; nothing for the relay. A dense chunk of machines and arms stays within 8 pieces of 8 KB (test).

## Saves and versions

- Game `version` 17. `GENERATOR_VERSION` stays 3. No `PROTOCOL_VERSION` bump.
- `migrate` 16 to 17: `settings.priceMode = "fixed"`, `head.prices` the whole fixed list (a saved mid-day list has only the 8 old items, and the new ones would sell for 0), `world.market = {sold: {}, stage: {}}`. 15 goes through 16. No code or test names the current version as a number (`saves.ts` `lobbyOfSave`, `saves.test.ts`): it reads `game.version`, and version 16 tests read `step2.json`, which is not made again.
- `parseWorld` checks every `MachineState`: a known recipe this kind makes, `in` with exactly the recipe's inputs (empty without a recipe), counts 0 to 20, `b` 0 to `smelterCoalTicks`, `t` below the craft's ticks, `t` 0 without `w`, `out` 0 and no `w` without a recipe, fuel fields only on a smelter. `market` has known priced items only.
- `market` goes through every place a world field needs: `newWorldData`, `dataOf`, `parseWorld`, `joinState`, `splitState`.
- `step2.json` (version 16) and both `d4` files load and run. `step3.json` is the new fixture, made by `buildStep3()`: a smelter and a crafter mid-craft, an arm mid-swing, demand mode mid-recovery.

## Screens

**Opening.** A tap on a machine in reach opens its panel; out of reach a note says "Too far away". With a building in hand the panel opens only when the tapped tile itself is part of the machine; otherwise the ghost is placed as today. On touch the ghost's drag area (`Board.tsx`, one tile around it) leaves out a machine's own tiles, so a machine next to the ghost can still be tapped. Hold still opens the options menu (Remove, Grab all items). Escape, E and the close button close the panel; in the recipe list Escape goes back first. So do the day's end, walking out of reach and the machine's removal.

**Panel** (approved, "Machine above items"), in the inventory sheet's place and dark plate style:

- Head: icon, name, status in words, "Pick recipe", Close.
- Machine row: input slots, an arrow with the progress bar and time, the output slot, the smelter's fuel slot with the seconds left in the burning coal. An empty input is a ghost of its item with `0/n`. Item names under the slots.
- The player's 10 bag slots below; the hotbar stays in place and in reach. While the panel is open a hotbar tap picks the item (as with the inventory sheet open) and never starts a ghost.
- Tap an item, then a machine slot, to put it in. Tap a machine slot with nothing picked to take. Drag works both ways, as in the inventory. Slots that do not take the picked item are muted.
- No recipe yet: the panel opens on the recipe list.
- Status words: Working, Waiting for motor (the first missing input), Output full, No coal, Pick a recipe.

**Your items** (d341, d342): the 10 bag slots are always 2 rows of 5, under the label "Your items", at the bottom of the panel in the same place as in the inventory sheet, with a line between them and the building. On a low phone on its side the building stands beside them.

**Desktop** (d340, d343): from 1100 x 640 px the panel and the inventory sheet are one wide panel (crafting queue, recipes in three columns, the building as a strip, your items). The query is `DESK_QUERY` in `client/desk.ts`.

**Recipe list** (approved, "Rows"): name, time, inputs with counts, arrow, output with count; the running one says "Current". One tap picks and goes back. Two columns when they fit, else one.

**Small phones.** Both work at 667 x 320 and 844 x 390 landscape and at 390 x 844: the head and the hotbar stay, the part between scrolls, tap targets are 44 px or more, and "Machine kit" and three inputs are never cut off.

**World.** Labels: "No recipe", "No coal", "Full" (output). Waiting for input has no label; the machine just looks idle. Working shows smoke and fire, or a moving gantry and lamp. No shake.

**Price mode** is a choice in the world settings before the start, next to difficulty, locked on Continue.

## Where a kind is listed

`types.ts` BuildingKind and ChunkDelta; `kinds.ts` KINDS, HOLD_MAPS; `items.ts`; `recipes.ts`; `tuning.ts`; `contents.ts` CONTENTS; `build.ts` place; `factory.ts` collect and the early return; `arm.ts`; `labels.ts`; `saves.ts` (map list, `parseWorld`); `area/chunk.ts`, `area/wire.ts`, `area/guest.ts`; `client/slots.ts` ITEM_NAMES; `art/icons.ts`; `art/sprites.ts`; `client/render.ts` (draw, ghost parts, near-repaint list, cull margins); `client/pick.ts`; `Board.tsx` `buildingUnder`; `client/carets.ts`; `client/builder.ts`.

Easy to forget, and silent when forgotten:

- New actions: `parse.ts` (every field checked) and `act.ts` `PHASE_TAKES`.
- `priceMode`: `parse.ts` `validConfig`, `checkConfig`, `normaliseConfig`, and `saves.ts` `parseHead`.
- The opened machine of a seat: `area/state.ts`, `area/host.ts`.

## Tuning (`src/tuning.ts`)

| Name                    | Value             | Basis                                             |
| ----------------------- | ----------------- | ------------------------------------------------- |
| `smelterSpeed`          | 1                 | Stone furnace speed 1                             |
| `smelterSecondsPerCoal` | 44.4              | 4 MJ of coal at 90 kW, about 13.9 plates per coal |
| `crafterSpeed`          | 0.5 / 0.75 / 1.25 | Assembling machine 1 / 2 / 3                      |
| `armFillFactor`         | 2                 | Ours                                              |
| `armFuelMax`            | 5                 | Ours                                              |
| `pictureHoldTicks`      | 120               | Ours: longer than one smelter craft (96)          |
| `randomBand`            | 800 to 1200       | Ours, thousandths                                 |
| `demandNights`          | 3                 | d129 ("3 to 4 nights")                            |

## Tests

- Footprints: `buildingAt` for all 9 tiles of a 3 x 3, also over chunk edges and corners; walking blocked by all 9; placing over any of them refused.
- Machines: every recipe in every machine that makes it, with the exact ticks; a recipe with too many inputs is not listed and is refused; a full output stops it; fuel use per coal, stop and go on without fuel mid-craft.
- Arm and machine: feeds every input and fuel, stops at the fill limit; a belt with 13 ore to 1 coal, also with 10 ore before the first coal, runs one smelter through one arm for 10 simulated minutes; takes only the output; never picks an item the machine refuses; target changed, removed or given another recipe mid-swing: nothing lost or duplicated.
- By hand: put and take, partly fitting, wrong slot, wrong item, out of reach; two takers; recipe change returns inputs, output and running inputs and leaves `f` and `b` exactly; no room changes nothing; remove and grab.
- Item count: a seeded random run of actions and ticks never loses or makes an item, apart from crafts, fuel and sales.
- Save and load mid-craft, mid-swing and mid-recovery gives the same run as no save. Version 15 and 16 fixtures load, run and sell a new item for its price; bad machine records are refused. A demand world goes from the lobby config through save and load with its mode.
- Hand crafting of every recipe. Stats as in "By hand".
- Prices over 10 days in each mode: fixed is constant; random keeps the step order and the band; demand gives 50, 67, 83, 100 for a raw item, handles a tie, an empty day, the same winner twice, two items in recovery and a save in between. A page's price list is the host's.
- The full chain ore to machine kit to pit by belts, arms and machines for one simulated day earns a hand-worked amount.
- Sync, over the real session and with the delayed worker port: status reaches a seat in range and not one out of range; slot contents only the opener; the piece closes on reach, removal and replacement; a smelter with an arm in and an arm out, steadily fed for 60 s, makes at most 5 chunk versions, and a stopped one shows it within 5 s; a piece in flight at Close opens nothing, and an open panel streams again after an area reset; the densest chunk fits; an owner drop with a partly filled machine loses nothing.
- Panel: tap and drag in and out, muted slots, recipe pick, close conditions, Escape, a touch tap on a machine next to the ghost, a hotbar tap on a building with the panel open.

## Done when

The tests pass, plus the full check in [README.md](README.md).

## Demo D6 script

1. A 60 s video: from ore to machine kit with arms, smelters and crafters, money climbing fast.
2. The price list in each of the three modes.
3. The preview link and the `tuning.ts` values.

## Out of scope

Tools and planting (3B). Sound (step 4, d139). Upgrades (step 5).
