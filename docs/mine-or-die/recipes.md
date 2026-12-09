# Mine or Die: recipes

Part of [README.md](README.md). The recipe tree proposed on 2026-12-09 is accepted as a start. Values are tuned by playing (decision 52).

Pit value is the money paid for one item dumped in the pit (decision 3).

## Recipes

| Step | Made in | Recipe                | Result       | Pit value |
| ---- | ------- | --------------------- | ------------ | --------- |
| 0    | Mine    | ore patch             | Iron ore     | 1         |
| 0    | Mine    | ore patch             | Copper ore   | 1         |
| 0    | Mine    | ore patch             | Coal         | 1         |
| 0    | Mine    | ore patch             | Stone        | 1         |
| 0    | By hand | tree                  | Wood         | 1         |
| 1    | Smelter | iron ore + coal       | Iron plate   | 4         |
| 1    | Smelter | copper ore + coal     | Copper plate | 4         |
| 1    | Smelter | stone + coal          | Brick        | 3         |
| 1    | Crafter | wood                  | Plank        | 2         |
| 2    | Crafter | iron plate            | Gear         | 10        |
| 2    | Crafter | copper plate          | Wire         | 10        |
| 2    | Crafter | plank + iron plate    | Crate        | 12        |
| 3    | Crafter | gear + wire           | Motor        | 40        |
| 3    | Crafter | crate + motor + brick | Machine kit  | 120       |

No power in the first version (decision 88). Mines, belts and crafters just run. Smelters burn coal as part of the recipe, as the smelter rows above show.

By hand, slowly (decision 8):

- Ore, coal and stone can be mined by hand. This is how the first mine gets built.
- Every recipe of step 1 to 3 can also be made by hand.

## Tools (decision 74)

- Bare hands always work for mining, chopping and crafting.
- A tool in the inventory speeds up chopping and mining only (decision 85).
- Tools are crafted items. They do not wear out.
- Decision 85 sets two tools as a start:

| Tool    | Costs                    | Effect          |
| ------- | ------------------------ | --------------- |
| Axe     | 2 planks + 1 iron plate  | Faster chopping |
| Pickaxe | 2 planks + 2 iron plates | Faster mining   |

- There is no hammer and no wrench. Hand crafting has one speed.

## Building costs (decision 76)

A start. Tuned by playing.

| Building | Costs                        |
| -------- | ---------------------------- |
| Belt     | 1 plank + 1 gear             |
| Mine     | 5 planks + 5 gears           |
| Smelter  | 10 bricks                    |
| Crafter  | 10 bricks + 5 gears + 5 wire |

## Wood

Wood is used for planks, crates, belts and mines.

Chopping a tree gives wood and usually one sapling (decision 26). Plant the sapling to grow a tree.
