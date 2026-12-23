# Mine or Die: recipes

Part of [README.md](README.md). The recipe tree proposed on 2026-12-09 is accepted as a start. Values are tuned by playing (decision 52).

Pit value is the money paid for one item dumped in the pit (decision 3). The pit takes every item; an item without a pit value (such as a sapling) gives 0 money, which is how players throw items away (decision 156).

Money is whole numbers only (decision 148). Prices are on a x100 scale: a raw item is worth 100, not 1, so a random or demand price for a cheap item still moves. Decision 148's "67, not 0.67" only shows the units: 67 is two thirds of a raw item (100). A plank is worth 200 (table below), so a plank at two thirds is 133. Money, `earned`, the quota and every price are whole numbers everywhere, and money shows as a whole number. When a random or demand price is computed, it is done with integers and rounded to the nearest whole number (half up), never below 1.

## Recipes

| Step | Made in | Recipe                | Result       | Pit value |
| ---- | ------- | --------------------- | ------------ | --------- |
| 0    | Mine    | ore patch             | Iron ore     | 100       |
| 0    | Mine    | ore patch             | Copper ore   | 100       |
| 0    | Mine    | ore patch             | Coal         | 100       |
| 0    | Mine    | ore patch             | Stone        | 100       |
| 0    | By hand | tree                  | Wood         | 100       |
| 1    | Smelter | iron ore + coal       | Iron plate   | 400       |
| 1    | Smelter | copper ore + coal     | Copper plate | 400       |
| 1    | Smelter | 2 stone (coal fuel)   | Brick        | 300       |
| 1    | Crafter | wood                  | Plank        | 200       |
| 2    | Crafter | iron plate            | Gear         | 500       |
| 2    | Crafter | copper plate          | Wire         | 1000      |
| 2    | Crafter | plank + iron plate    | Crate        | 1200      |
| 3    | Crafter | gear + wire           | Motor        | 4000      |
| 3    | Crafter | crate + motor + brick | Machine kit  | 12000     |

A gear is 1 iron plate (400) and sells for 500: +100 per gear, while a plate is +200 over its ore and coal (1B feedback, was 2 plates for 1000 in the first 1B build). A belt (1 plank + 1 gear) now costs 1 plank + 1 plate of material, a mine 5 planks + 5 plates.

No power in the first version (decision 88). Mines, belts and crafters just run. Smelters burn coal as fuel from their fuel slot (d88, d141), not as a recipe input: brick is 2 stone, and the "+ coal" on the iron and copper rows is the same fuel. The recipe table in `specs/3a-full-chain.md` is the source.

By hand, slowly (decision 8):

- Ore, coal and stone can be mined by hand. This is how the first mine gets built.
- Every recipe of step 1 to 3 can also be made by hand.
- Step 1 already has hand mining and hand crafting of plank, iron plate (iron ore and coal) and gear (decision 97).

Amounts and times per recipe are a start taken from Factorio's numbers (decision 108). They are in the specs ([specs/1a-world.md](specs/1a-world.md), [specs/3a-full-chain.md](specs/3a-full-chain.md)) and in the game's tuning file.

## Machines (decisions 98 and 128)

- An **arm** grabs an item from one tile and drops it on another. Arms load and unload smelters and crafters. A mine drops straight onto a belt and a belt runs straight into the pit; they need no arm. The arm arrives with the smelter and crafter in step 3.
- The 1x2 splitter and the arm come in slice 1C (decisions 207, 208, 214, 215); inventories take items only through arms. No underground belts in the first version.
- Machines have inventory slots for input and output and come in tiers. The basic crafter has one input slot and one output slot.
- A "pick recipe" button lists every recipe the machine can make. The chosen recipe shows ghost items in the slots.
- Items go in and out by hand the same way as in the inventory: tap an item, then tap the slot. Tapping a slot with nothing highlighted takes its items (decision 105).

## Prices (decision 129)

The pit values above are the normal prices, in whole money on a x100 scale (decision 148). A price list shows at the start of every day: item and name on the left, price on the right. Price mode is a world setting, locked at creation (decision 130):

| Mode   | What                                                                                                                 |
| ------ | -------------------------------------------------------------------------------------------------------------------- |
| Fixed  | The values never change.                                                                                             |
| Random | Prices change every day inside a band. A simple item is never worth more than a complex one.                         |
| Demand | The item sold most the day before is worth less the next day and climbs back to its normal value over 3 to 4 nights. |

## Tools (decision 74)

- Bare hands always work for mining, chopping and crafting.
- A tool in the inventory speeds up chopping and mining only (decision 85).
- Tools are crafted items. They do not wear out.
- Decision 85 sets two tools as a start:

| Tool    | Costs                    | Effect          |
| ------- | ------------------------ | --------------- |
| Axe     | 2 planks + 1 iron plate  | Faster chopping |
| Pickaxe | 2 planks + 2 iron plates | Faster mining   |

- A tool makes its work 2 times faster from any slot of the inventory (decision 294). One tool takes one slot and is worth nothing in the pit.

- There is no hammer and no wrench. Hand crafting has one speed.

## Building costs (decision 76)

A start. Tuned by playing.

| Building | Costs                        |
| -------- | ---------------------------- |
| Belt     | 1 plank + 1 gear             |
| Chest    | 4 planks                     |
| Mine     | 5 planks + 5 gears           |
| Smelter  | 10 bricks                    |
| Crafter  | 10 bricks + 5 gears + 5 wire |

A chest (decision 191) is made by hand in 0.5 s, like a belt, and has no pit value. A mine's cost is unchanged.

Costs apply from the first slice; buildings are never free (decision 95). The crafter above is Crafter I. The arm and the higher crafter tiers (II and III) get a cost in [specs/3a-full-chain.md](specs/3a-full-chain.md).

## Wood

Wood is used for planks, crates, belts and mines.

Chopping a tree gives wood and usually one sapling (decision 26). Plant the sapling on free ground: it is a full tree after 3 minutes of play (decision 296).
