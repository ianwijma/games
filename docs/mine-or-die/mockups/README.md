# Mine or Die mockups

The accepted look of the game: "Furnace Night", round 4. See decisions 62 and 66 in [../decisions.md](../decisions.md). Details are fixed while building. These are mockups, not game code.

The axe and the pickaxe are decided (decision 85). The hammer and the wrench on the kit sheet are not in the game.

## Files

| File              | What                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------- |
| `w4.js`           | The drawing code. Plain JS, builds inline SVG in the page. No dependencies.                    |
| `world-wide.html` | Page that draws the wide world. 1600 x 1000.                                                   |
| `phone.html`      | Page that draws the phone screen with HUD and build bar. 390 x 844.                            |
| `kit-sheet.html`  | Page that draws the labelled kit: machines, tiles, nature, items, tools, players. 1560 x 1400. |
| `world-wide.webp` | Rendered image of the wide world.                                                              |
| `phone.webp`      | Rendered image of the phone screen.                                                            |
| `kit-sheet.webp`  | Rendered image of the kit sheet.                                                               |

## G1: the step 1 art set (decision 109)

Approved by the owner (decision 173). `g1.js` builds on the engine of `w4.js` and holds the drawing code the renderer ports (spec 1A).

| File                | What                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `g1.js`             | The drawing code: mine, belt, player, trees, mountain. Needs `w4.js`.                                       |
| `g1-buildings.html` | Mine in four rotations with its output tile, belt straight in four and turn in eight, the pit. 1560 x 1470. |
| `g1-world.html`     | Terrain tiles, mountain and trees before and after, nature sprites. 1560 x 1300.                            |
| `g1-players.html`   | Four facings, the working pose, the ten colours, the hidden outline before and after. 1560 x 1400.          |
| `g1-scene.html`     | A phone screen with everything in it, no HUD. 390 x 844, rendered at a device scale factor of 2.            |
| `g1-*.webp`         | The rendered image of each page.                                                                            |

Directions: 0 = +x (down right), 1 = +y (down left), 2 = -x (up left), 3 = -y (up right). A building's `rot` and a player's `face` use the same numbers. The mine's chute follows the "Mine output tile" table of spec 1B.

Weak spots fixed here: mountains (faceted peaks in three heights), trees (pines and leaf trees), the hidden player outline (a filled silhouette in the player's colour). The wrench is not in the game (decision 85), so it is not redrawn.

## G4: the step 3 art set (decisions 269 to 273)

Approved by the owner (decisions 269 to 272). Only the chosen option is in each image. The drawing code is in `games/mine-or-die/src/art/machines.ts` and `machineicons.ts`.

| File                    | What                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| `g4-smelter.webp`       | The brick kiln, idle and burning, in four rotations, and in the game at zoom 0.7.           |
| `g4-crafters.webp`      | Crafter tiers I, II and III: one body with 1, 2 or 3 gantries, in four rotations.           |
| `g4-machine-panel.webp` | The machine panel: the machine's slots above the player's items. Crafter III and a smelter. |
| `g4-pick-recipe.webp`   | The recipe list: one row per recipe with inputs, output and time.                           |
| `g4-icons.webp`         | The new item icons: copper plate, brick, wire, crate, motor, machine kit.                   |

Items leave a smelter or crafter only by arm or by hand (decision 273): the art has no output chute.

## G5: tools and saplings (decisions 290 to 293)

Approved by the owner (decisions 290 to 293). Only the chosen option is in each image, drawn by the final game code. The drawing code is in `games/mine-or-die/src/art/tools.ts` and `youngtree.ts`.

| File                 | What                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `g5-tools.webp`      | The axe (broad head) and the pickaxe (twin spikes, tilted): large, and in the hotbar at scale 2.              |
| `g5-sapling.webp`    | The sapling item (roots in a sack): large, in the hotbar, and next to the young trees it grows into.          |
| `g5-young-tree.webp` | The fenced young tree, conifer and leafy, sprout and young tree: large, beside full trees, at zoom 1 and 0.7. |

The pickaxe is drawn a little larger than first approved, with thicker spikes and lighter iron, so it reads on the dark hotbar slot at device scale 1 and 2. The shape is the approved one. The sapling item replaces the old sprout everywhere the item is drawn. Stage two of the leafy tree is drawn smaller than first approved, so the last step to the full tree shows.

## Layout wireframes (decision 136)

Approved wireframes. They fix the layout, not the art; the art is Furnace Night as above. Item names and numbers in them are illustrations only. The day-end sample numbers count total money against the quota, which differs from decision 99 (only today's earnings count); spec 1B follows decision 99.

| File                    | What                                                                                                                                                                                               |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inventory-layout.webp` | The inventory and hotbar (decisions 104, 134). **Only the "After" half counts.** The "Before" half is the round 1 draft, kept for comparison. When the sheet is open, its button turns into Close. |
| `day-end-sequence.webp` | The day-end sequence (decision 135): splash, money against quota, productivity, distance walked, the day report with chat, and a graph tapped open.                                                |
| `screen-corners.webp`   | The screen corners (decision 166). **Only the "After" half counts.** Menu button top right in the HUD row, minimap under the HUD, chat icon bottom right directly above the inventory button.      |

Their spec sections are in [../specs/1a-world.md](../specs/1a-world.md) (inventory) and [../specs/1b-factory.md](../specs/1b-factory.md) (day end). The source PNGs are not committed (the asset rule allows SVG and WebP only).

Screen corners (decision 166): `inventory-layout.webp` still shows the chat icon in its old place. Decision 166 wins: the menu button sits top right in the HUD row, and the chat icon sits bottom right, directly above the inventory button. `screen-corners.webp` (approved) replaces the chat position shown in `inventory-layout.webp`; everything else in `inventory-layout.webp` still counts.

## Player colours (decision 165)

The kit sheet draws four players (orange, blue, green, red) to show the figure from the front and the back. They are examples of the figure, not the game's colours. The game uses a palette of 10 (spec 1A, "Players"), assigned by seat order and from 2B by the character's creation order (spec 1A, "Assignment"), with the name over the head as the second signal and no shape badges, under the exception in `docs/design.md` for games with more than 4 players (decision 167). Green and red are not in it: the green is lost against trees and the red is the danger colour in `docs/design.md`. The four figures in `kit-sheet.webp` stay as drawn until the G1 art round redraws them with palette colours.

## Look at a page

Open an `.html` file in a browser. It needs only `w4.js` next to it.

## Re-render the images

The repo allows SVG, WebP, Opus and WOFF2, at most 500 KB per file. Render a PNG outside the repo, then convert it.

1. Open the page in headless Chrome at the size in the table above, with a device scale factor of 1. Save a screenshot as a PNG in a temp folder.
2. Convert it with `ffmpeg -i in.png -c:v libwebp -quality 90 out.webp`.
3. If the file is over 500 KB, lower the quality until it fits and still reads.
4. Run `node scripts/check-assets.mjs`.

Never commit the PNG.

## Known weak spots

| Spot                  | Problem                                |
| --------------------- | -------------------------------------- |
| Mountains             | They read as flat blocks.              |
| Hidden player outline | The outline behind a machine is faint. |
| Wrench                | It looks like a hook.                  |

The "Trees" row is gone: the game's own full trees (`drawConifer`, `drawLeafy`) are drawn with foliage, as seen in `g5-young-tree.webp`. Mountains and the hidden outline were not checked in the running game, so they stay.
