# Mine or Die mockups

The accepted look of the game: "Furnace Night", round 4. See decisions 62 and 66 in [../decisions.md](../decisions.md). Details are fixed while building. These are mockups, not game code.

The hand tools drawn on the kit sheet are not decided content. See open question 37 in [../open-questions.md](../open-questions.md).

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
| Trees                 | All trees are bare. Forests look dead. |
| Hidden player outline | The outline behind a machine is faint. |
| Wrench                | It looks like a hook.                  |
