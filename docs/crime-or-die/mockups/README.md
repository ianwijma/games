# Crime or Die: mockups

Pictures made while designing the game. Mockups only, not game code. Own identity: no names, logos or art from any existing game. The look is **R2 "Dusk shopfronts"**, pixel art, buildings at 3x (decisions 11, 29, 35).

## Which pictures are current

| Picture                                                             | Status                      | What it shows                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `town-r2-landscape.webp`, `town-r2-zoomed-out.webp`                 | Current                     | The R2 town at play zoom and zoomed out.                                                                                                                                                                                                                                                                                                          |
| `scale-s3.webp`                                                     | Current                     | Building scale 3x (decision 35). `scale-sheet.webp` compares 1.5x, 2x and 3x.                                                                                                                                                                                                                                                                     |
| `map-whole.webp`, `map-sheet.webp`, `map-closeup.webp`              | Current, redrawn 2026-12-22 | A 3-island example from `map.md`. Hub in the middle with the airport. Each island has all zones and its own road skeleton (loop and spokes, twin riverside roads, coastal trunk with spurs). Water gaps 1.05 and 1.25 km, two crossings each. Big blocks with small streets and walking alleys, no plain grid. Decisions 44, 91, 111, 134 to 138. |
| `screen-day-end.webp`, `screen-game-over.webp`, `screen-phone.webp` | Current, redrawn 2026-12-22 | Day-end, "LIGHTS OUT" and phone menu. Numbers follow decisions 33, 80, 82, 115 and 126 (see below).                                                                                                                                                                                                                                               |
| `lobby-world-1-lobby.webp` to `lobby-world-4-phone.webp`            | Approved 2026-12-25         | Wireframes, now and after: the World part of the lobby, the short entry with "My worlds", the map generator inside the lobby, and the lobby on a phone (decisions 293 and 294).                                                                                                                                                                   |
| `screen-hud-landscape.webp`, `screen-hud-portrait.webp`             | **History**                 | Old HUD: two cash boxes, heat stars, a Brake button on foot, no health or weapon. Replaced by the compact HUD (decisions 139 and 144), the main button and the wheel button (decision 142). To be redrawn once the buttons are final.                                                                                                             |
| `a-*`, `b-*`, `c-*`, `d-*`, `art-direction.webp`, `sheet.html`      | **History**                 | Round 1: four looks (sunny poster, neon night, pixel grit, toy diorama). The owner chose pixel grit.                                                                                                                                                                                                                                              |
| `grit-*`                                                            | **History**                 | Round 2: three grittier pixel variants. Led to R2.                                                                                                                                                                                                                                                                                                |
| `town-r1-*`, `town-r3-*`, `town-sheet.webp`                         | **History**                 | Round 3 towns in the two looks that lost to R2.                                                                                                                                                                                                                                                                                                   |

## The numbers on the day-end and game-over screens

4 players. Day-1 quota is $5,000 solo plus 25% for each extra player, so 3 x 25% gives **$8,750** (decisions 82, 115). The default step is 10% of that, **$875 a day** (decision 115). So day 3 is $10,500, day 4 is $11,375 and day 7 is $14,000. The six passed days add up to $65,625. Combo is capped at x3 (decision 80). Pay amounts stay in the ranges of decision 126, for example the biggest haul is $2,900, under the $3,000 top of a stolen car. The earned-per-player bars add up to the banked total ($10,620).

## Files

| File                                                | What                                                                                                                                                                                          |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `co.js`                                             | Drawing code. Plain JS, builds inline SVG. Four styles, three cameras. No deps. Its pixel font draws W, M and N alike, so new pictures set words in a plain bold font instead.                |
| `town.js`                                           | The R2 town (and styles r1 to r3). Needs `co.js`.                                                                                                                                             |
| `scale.html`, `town.html`                           | Pages for the scale and town pictures. `?s=3` and similar pick one view.                                                                                                                      |
| `screens.html`                                      | Day-end, game-over and phone screens. `?s=day-end`, `?s=game-over`, `?s=phone`. 844 x 390, device scale 2.                                                                                    |
| `map.js`                                            | The whole-map generator. Every pixel comes from rules in `map.md`: islands, zones, districts, skeletons, bridges. One pixel is 12 m before the 2x upscale; roads are drawn about 2x too wide. |
| `map.html`                                          | `?v=whole` (2664 x 1920), `?v=near` (844 x 390, device scale 2), `?v=sheet` (2480 x 1380, with legend).                                                                                       |
| `a-*.html` to `d-*.html`, `sheet.html`, `grit.html` | History pages for round 1 and 2.                                                                                                                                                              |
| `*.webp`                                            | Rendered images.                                                                                                                                                                              |

## Re-render

Open a page in headless Chrome at its size, save a PNG outside the repo, convert with `ffmpeg -i in.png -c:v libwebp -quality 80 out.webp`, run `node scripts/check-assets.mjs` (500 KB a file). Never commit the PNG. The map pictures use quality 80 and stay under 450 KB.

```sh
chrome-headless-shell --no-sandbox --force-device-scale-factor=2 --allow-file-access-from-files \
  --virtual-time-budget=40000 --window-size=844,390 --screenshot=/tmp/screen-day-end.png \
  "file://$PWD/docs/crime-or-die/mockups/screens.html?s=day-end"
```
