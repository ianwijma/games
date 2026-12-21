# Slice 3A: full chain

Step 3, first slice. Game only. Ends at demo D6. Needs [2c-stream-scale.md](2c-stream-scale.md) (machines sync through area payloads).

## Goal

The whole recipe tree of [../recipes.md](../recipes.md): arms, smelters and crafters in tiers, machine slots with a recipe picker, every recipe by hand too, and the three price modes.

## Before code

| Gate                                              | Blocks                 | State              |
| ------------------------------------------------- | ---------------------- | ------------------ |
| G4 Art mockups, step 3 set, four rotations (d109) | Final sprites, demo D6 | To draw (designer) |
| d106 follow-up from D2: storage chest yes or no   | A chest, if yes        | Asked at D2        |

G4 covers: the arm (idle and swinging), the smelter (idle and burning), each crafter tier, in four rotations; the machine panel; the icons of every new item.

## Scope

### Buildings

| Building    | Size  | Slots (d128)                          | Speed      | Cost (d76 or default)                        |
| ----------- | ----- | ------------------------------------- | ---------- | -------------------------------------------- |
| Arm         | 1 x 1 | none (holds one item while it swings) | see tuning | 1 gear + 1 iron plate + 1 plank (default)    |
| Smelter     | 2 x 2 | input, fuel, output                   | 1          | 10 bricks (d76)                              |
| Crafter I   | 3 x 3 | 1 input, 1 output (d128)              | 0.5        | 10 bricks + 5 gears + 5 wire (d76)           |
| Crafter II  | 3 x 3 | 2 inputs, 1 output                    | 0.75       | 1 Crafter I + 5 motors + 10 bricks (default) |
| Crafter III | 3 x 3 | 3 inputs, 1 output                    | 1.25       | 1 Crafter II + 2 machine kits (default)      |

The tiers and slots are d141. Their costs are defaults.

### Rules

| Rule                 | What                                                                                                                                                                                                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arm (d98)            | Takes from the tile behind it and drops on the tile in front of it, in its rotation. Source: a belt (the front item the target accepts), a machine's output slot, or a mine's held item. Target: a belt with room, a machine input or fuel slot that accepts the item, or the pit. One item per swing. No filter. Reach 1 tile. |
| Mine and belt        | As in 1B: a mine drops straight onto a belt or the pit, a belt runs straight into the pit (d98). Machines take nothing from belts by themselves; arms load and unload them.                                                                                                                                                     |
| Pick recipe (d128)   | A machine runs one chosen recipe. The "pick recipe" button lists every recipe that machine can make. The chosen recipe shows ghost items in the empty slots. Changing the recipe is all or nothing (Slots and transfers below).                                                                                                 |
| Machine cycle        | When the inputs for one craft are in the slots and the output slot has room, the machine starts; it takes `time / speed` seconds. Slot size is 20 (the stack size). Arms stop filling an input at twice what one craft needs.                                                                                                   |
| Smelter fuel (d88)   | Coal goes in the fuel slot. One coal gives `smelterSecondsPerCoal` seconds of work. Without fuel the smelter stops.                                                                                                                                                                                                             |
| By hand (d8, d97)    | Every recipe can also be crafted by hand at hand speed 1. Hand smelting uses one coal per craft, which is slower than a smelter on purpose.                                                                                                                                                                                     |
| Slots by hand (d105) | Tap an item to highlight it, then tap a machine slot to put it in. Tapping a machine slot with nothing highlighted takes its items into your inventory.                                                                                                                                                                         |
| No power             | Mines, belts, arms and crafters just run (d88).                                                                                                                                                                                                                                                                                 |

### Slots and transfers

One function, `accepts(machine, slot, item)`, decides every transfer: hand, hotbar, sheet and arm all call it. The host checks it when an action is applied, never the client.

- Input slot: only an item the chosen recipe uses in that slot. Fuel slot: coal only. Output slot: nothing goes in; it can only be taken from.
- A put moves `min(stack, room)` (room = 20 minus what is there). The rest stays in the player's inventory. A take moves what fits into the inventory; the rest stays in the slot. Moving nothing is a refusal.
- Actions run one at a time on the host. When two players take the same stack, the first gets it and the second finds the slot empty and is refused.
- The inputs of a running craft leave the slots when it starts and live in the machine as work in progress. Fuel in the burning coal is a time buffer, not an item.
- **Recipe change** is atomic. What is refunded: every item in the input slots and the output slot, plus the inputs of the craft in progress (the craft is cancelled). What stays: the fuel slot's coal stack and the burning buffer (the seconds left of the coal already burning), because fuel does not depend on the recipe. The changer must have room for everything refunded and only that. If not, nothing changes and the action is refused. Otherwise the refund moves to the changer, the progress resets and the new ghost items show.
- **Remove** (anyone, d92) follows the same rule: the machine's slot items and work in progress go to the remover with the building item, or the removal is refused. An arm's held item goes the same way.
- **Arm item ownership.** An arm takes the item at the start of a swing and owns it until it drops it. The target is looked up again at the end of the swing, not at the start. If it refuses (full, a changed recipe, a removed or turned building), the arm holds the item and tries again each tick. It does not start another swing. A turned arm drops on its new front tile.
- **Save and resume** keep work in progress, progress, the arm's held item and the swing's progress.

### Recipes (adapted from Factorio's numbers, d108)

| Recipe                             | In                          | Out            | Time (s)               | Made in                    |
| ---------------------------------- | --------------------------- | -------------- | ---------------------- | -------------------------- |
| iron plate                         | 1 iron ore                  | 1 iron plate   | 3.2                    | Smelter, hand (+1 coal)    |
| copper plate                       | 1 copper ore                | 1 copper plate | 3.2                    | Smelter, hand (+1 coal)    |
| brick                              | 2 stone                     | 1 brick        | 3.2                    | Smelter, hand (+1 coal)    |
| plank                              | 1 wood                      | 2 plank        | 0.5                    | Crafter I+, hand           |
| gear                               | 2 iron plate                | 1 gear         | 0.5                    | Crafter I+, hand           |
| wire                               | 1 copper plate              | 2 wire         | 0.5                    | Crafter I+, hand           |
| crate                              | 1 plank + 1 iron plate      | 1 crate        | 0.5                    | Crafter II+, hand          |
| motor                              | 1 gear + 2 wire             | 1 motor        | 2                      | Crafter II+, hand          |
| machine kit                        | 1 crate + 1 motor + 1 brick | 1 machine kit  | 10                     | Crafter III, hand          |
| belt, mine, arm, smelter, crafters | building costs above        | 1              | 0.5 (mine, crafters 2) | hand (carried items, d134) |

Pit values stay as in [../recipes.md](../recipes.md).

### Price modes (d129, d130)

- A locked world setting: fixed, random or demand. **Default: fixed** (d130 lists no default for it).
- Fixed: the pit values of `recipes.md`.
- Money has no fractions (d148): prices, `money`, `earned` and `quota` are whole numbers (1B), on a x100 scale (a raw item is worth 100, `recipes.md`). Random and demand prices are computed with integers and rounded to the nearest whole number (half up), never below 1. A base item (100) therefore still moves: 80 to 120 in random, 50 at the demand drop.
- Random: each day start, in the fixed item order of `recipes.md`, draw one factor per item as a whole number of thousandths from 800 to 1200 (`ctx.random`); the price is `floor((pit x f + 500) / 1000)`, at least 1. Then clamp from the highest recipe step down: an item of a lower step is capped at the cheapest (already clamped) price of the next higher step. Equal is allowed.
- Demand: each item has a recovery stage 0 to 3 (50%, 67%, 83%, 100%; the price is `floor((pit x (3 + stage) + 3) / 6)`, at least 1: 50, 67, 83 and 100 for a raw item of pit value 100; 100, 133, 167 and 200 for a plank of 200), stage 3 at the start of the game. The count of an item sold today is kept for hand and belt sales. At day start, in this order: (1) every stage rises by 1 (to at most 3), one night of recovery; (2) the winner, the item with the highest count, goes to stage 0, even if it was already climbing back (its penalty restarts). Ties go to the item first in the `recipes.md` order. A day with no sales has no winner: step 1 still runs (every item climbing back recovers one night) and step 2 drops nothing. Several items can be climbing back at once. The stages are in `State` and in the save.
- Money shows as a whole number everywhere, in the HUD, the price list and the day-end screen (d148): a raw item at two thirds is 67 and a plank at two thirds is 133, never 0.67 or 1.33. d148's "67, not 0.67" is an illustration of the units only.
- The price list (item and name on the left, price on the right) is the day-start slip and the menu sheet section of 1B. In random and demand modes it also shows the change against the pit value.

### Sync

- Machines send status (working, waiting for input, waiting for room, no fuel) and recipe in their chunk's area payload (runtime-study.md, "Machines"). Slot contents go only to a seat that opened the machine (below, and 2C). Arms send their swing state.
- Opening a machine panel sends an "open" action; slot contents then update at most 4 a second while it is open.

### Saves and versions

- This slice changes State, Action, Event and the saved world, so it bumps the game `version` to 5 (4 is the first public Step 2 build; table in 2A; `games/README.md:119`). The relay refuses a cached older page in a new room (`packages/relay-core/src/hub.ts:502-510`), so there is no `PROTOCOL_VERSION` bump. `migrate` gets a step from the step 2 release: old saves become price mode fixed with no demand history, no machines or arms, and their locked settings stay as they were (d33). New saves keep the demand history for the nights it needs.
- Test: the step 2 fixture (`games/mine-or-die/test/saves/step2.json.gz`) loads, runs a day on fixed prices and saves again; the new save is checked in as the step 3 fixture. `GENERATOR_VERSION` stays 1 here. Matrix test (2B): the D4 and step 2 fixtures both load in this build through `migrate`; a cached version 4 page against a version 5 room is refused.

## Screens

- The machine panel: tapping a machine opens a paper sheet with its slots, the ghost items, status, a progress bar and the "pick recipe" button. **Layout from the G4 mockup.**
- The pick-recipe list: one row per recipe with inputs, output and time.
- The world-settings slip gains the price mode.

## Out of scope

Tools and planting (3B). Sound (step 4, d139). Upgrades (step 5).

## Tuning (d108, in `src/tuning.ts`)

| Name                         | Value             | Basis                                                                                               |
| ---------------------------- | ----------------- | --------------------------------------------------------------------------------------------------- |
| `armSwingsPerSec`            | 0.83              | The basic inserter moves about 0.83 items/s chest to chest (about 302°/s rotation; measure in play) |
| `smelterSpeed`               | 1                 | Stone furnace speed 1                                                                               |
| `smelterSecondsPerCoal`      | 44.4              | 4 MJ of coal at 90 kW, about 13.9 plates per coal                                                   |
| `crafterSpeed` I/II/III      | 0.5 / 0.75 / 1.25 | Assembling machine 1 / 2 / 3                                                                        |
| `armFillFactor`              | 2                 | Ours                                                                                                |
| `randomBand`                 | 0.8 to 1.2        | Ours                                                                                                |
| `demandDrop`, `demandNights` | 0.5, 3            | d129 ("3 to 4 nights")                                                                              |

## Tests

- Arm: every source and target pair, one item per swing at the set rate, nothing when the target refuses.
- Smelter: fuel use, stops without fuel, each recipe. Crafter tiers: a recipe with too many inputs for a tier is not in its list.
- Pick recipe: ghost items; a change moves the input slots, the output slot and the craft's refunded inputs to the changer, and leaves the fuel slot stack and the burning buffer exactly as they were (check both numbers before and after); room is counted for the refund only, so a full inventory with a fuel stack still allows a change when the refund fits; with no room for the refund nothing changes.
- Transfers: a put into a full or wrong slot moves the part that fits or is refused; two players taking one stack, the second is refused; removing a machine returns slots, work in progress and an arm's held item, or is refused.
- Arm: the target is turned, removed, or its recipe changed mid-swing: the item is held and never lost or duplicated; it drops when a target accepts.
- Save and resume mid-craft and mid-swing give the same result as no save.
- Hand crafting of every recipe.
- Stats (1B, "Day samples"): a machine's or an arm's output adds no action for anyone; a hand craft counts one action per craft, whatever the output count, and a hand smelt counts too; selling adds none; putting items in or taking them out of a machine by hand adds none; the machine kit placed by hand counts as a placement.
- Price modes over 10 days: fixed is constant; random keeps the step order and moves raw items of pit value 100 inside 80 to 120 (a seeded case); demand drops and climbs back in 3 nights, and alternating two items still sells below the pit value. Also: a raw item at 50, then 67, 83 and 100, and a plank at 100, then 133, 167 and 200 (whole numbers, d148); a price never below 1; an empty day while an item climbs back (no winner, nothing drops, that item's stage rises by one); a tied day (the first item wins); the same winner twice (stage back to 0); a save and reload mid-recovery.
- A full chain ore → plate → gear → motor → machine kit → pit, run for a simulated day, earns the expected money (a hand-worked number).
- Sync: a machine's status reaches a guest in range and not one out of range.

## Done when

The tests pass, plus the full check in [README.md](README.md).

## Demo D6 script

1. A 60 s video: from ore to machine kit with arms, smelters and crafters, money climbing fast.
2. The price list in each of the three modes.
3. The preview link and the `tuning.ts` values.

## Defaults

- Arm cost, Crafter II and III costs, the random band and demand drop as listed.
- An arm picks the front item of a belt only if the target accepts it; otherwise it waits.
- A mine's held item can be taken by an arm.
- Walking (d159): smelters, crafters and arms block walking like mines (`moveStep`, 1B "Belt carry"); belts stay walkable and carry the player.
- Changing a recipe returns the input slots, the output slot and the craft's refunded inputs to the player who changed it, or is refused; the fuel slot and the burning buffer stay (Slots and transfers).
