# Mine or Die: the world

Part of [README.md](README.md). "Mine or Die" is a running title (decision 1). Confirmed rules carry a decision number from [decisions.md](decisions.md). Everything else here is not decided.

## Decided for the first version

| Decision | Topic             | Rule                                                                                                                                                                   | Type |
| -------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 12       | Map               | Generated from a seed.                                                                                                                                                 | GAME |
| 12       | Seed              | Locked at creation. It cannot change later.                                                                                                                            | GAME |
| 25, 53   | Map size          | A lobby setting: small 128 x 128, medium 192 x 192, large 256 x 256, each showing its size, plus a custom size. Custom has no limit. A bigger map makes a bigger save. | GAME |
| 25, 33   | Map size lock     | Locked at creation, like the seed.                                                                                                                                     | GAME |
| 30       | Pit               | Fixed in the middle of the map. Players start next to it.                                                                                                              | GAME |
| 39       | Start area        | No lakes or mountains at the pit. A starter patch of each ore and some trees within reach.                                                                             | GAME |
| 13       | Mines             | Placed on ore patches.                                                                                                                                                 | GAME |
| 13       | Ore patches       | Finite. A patch runs out.                                                                                                                                              | GAME |
| 63       | Patch sizes       | Ore patches come in different sizes and can be large. One patch can hold several mines.                                                                                | GAME |
| 37       | Ore kinds         | Four in the first version: iron, copper, coal and stone.                                                                                                               | GAME |
| 13       | Ore plenty        | How plentiful ore patches are is a lobby setting.                                                                                                                      | GAME |
| 38       | Ore plenty levels | Three levels: scarce, normal, rich. Default is normal.                                                                                                                 | GAME |
| 33       | Ore plenty lock   | Locked at creation.                                                                                                                                                    | GAME |
| 14, 51   | Lakes             | Ground tiles that are water, not objects. Block. No walking, no building on or over them. You go around.                                                               | GAME |
| 14, 51   | Mountains         | Raised ground tiles, not objects. Block. No walking, no building on or over them. You go around.                                                                       | GAME |
| 15       | Trees             | Collected for wood. Wood is used in certain crafts.                                                                                                                    | GAME |
| 15       | Trees regrow      | Only if a player plants them.                                                                                                                                          | GAME |
| 26       | Saplings          | Chopping a tree gives wood and usually one sapling. Saplings are how trees are planted.                                                                                | GAME |
| 81       | Unseen areas      | An area that has not arrived yet on a device is covered in dark smog.                                                                                                  | GAME |
| 16       | Anything else     | No other world features in the first version.                                                                                                                          | GAME |

## What this means for saves

These are findings, not decisions. See [save-and-resume.md](save-and-resume.md).

- With a locked seed, the terrain is not stored. The game makes it again from the seed (follows from decision 12).
- A save holds only what players changed: chopped trees, planted trees, emptied ore, buildings (finding, not confirmed). A bigger map (decision 25) means more that can change, so a bigger save. Saves have no size cap (decision 43).
- The map generator must give the same map for the same seed in every game version that can load the save. A change to the generator breaks old saves (finding, not confirmed).

## Open points

None about the world. One open question (39) and two proposals (38 and 40) exist, see [open-questions.md](open-questions.md).

The pit size is not decided. The mockup drew the pit as 3 x 3 tiles. That is a starting point (see [README.md](README.md), "Art style").

## Ideas for later (not decided)

Recorded so they are not lost. None of these are in the first version.

| Feature                    | What it gives                                | Note                                      |
| -------------------------- | -------------------------------------------- | ----------------------------------------- |
| Rivers with bridges        | A way across water. Water wheels give power. | Rivers would block until bridged.         |
| Water pumps                | Water from lake shores.                      | Needs a use for water first.              |
| Tunnels through mountains  | A way through. Rare ore inside.              | Mountains would stop being a plain block. |
| Sand and clay              | Glass and bricks.                            | Two new materials, two new crafts.        |
| Fertile soil and farms     | Crops.                                       | Needs a use for crops.                    |
| Hot springs                | Free power.                                  | Fixed places, found by seed.              |
| Ruins and crates           | One-off loot or a recipe.                    | Loot taken must be stored in the save.    |
| Oil seeps                  | Fuel and plastics.                           | Late game.                                |
| Fog                        | Hides the map until someone walks there.     | Explored area must be stored in the save. |
| Richer ore patches far out | More ore the further from the pit.           | Makes distance matter.                    |
| Sawmill                    | Wood made automatically.                     | Wood is manual at first.                  |
