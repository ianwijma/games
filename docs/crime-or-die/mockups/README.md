# Crime or Die: art direction mockups

Four looks for the same scene: a crossing, a tram, a car, the player with a bat, a smashed fruit stand, cash and day timer. Mockups only, not game code. Own identity: no names, logos or art from any existing game.

| Look | Name           | Idea                                                      |
| ---- | -------------- | --------------------------------------------------------- |
| A    | Sunny poster   | Flat vector, hard shapes, long flat shadows, cream + teal |
| B    | Neon night     | Dark city, glowing edges, headlight beams, wet road       |
| C    | Pixel grit     | Real low-res pixels, dither shadows, grimy palette        |
| D    | Toy diorama    | Pastel plastic bricks with studs, soft shadows, haze      |

## Files

| File                              | What                                                                             |
| --------------------------------- | -------------------------------------------------------------------------------- |
| `co.js`                           | Drawing code. Plain JS, builds inline SVG. Four styles, three cameras. No deps.   |
| `a-*.html` to `d-*.html`          | One page per look. 390 x 844.                                                     |
| `sheet.html`                      | All four side by side. `?t=Title` sets the title. 1500 x 930.                     |
| `*.webp`                          | Rendered images (device scale factor 2 for the phone screens).                    |

## Re-render

Open a page in headless Chrome at its size, save a PNG outside the repo, convert with `ffmpeg -i in.png -c:v libwebp -quality 85 out.webp`, run `node scripts/check-assets.mjs`. Never commit the PNG.
