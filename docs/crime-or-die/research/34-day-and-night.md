# 34. Day and night

How the light changes over a day, as smoothly as possible. Research date: 2026-12-23.

## Recommendation (start here)

1. **One game day runs from 06:00 to 22:30 in 15 minutes.** The last call falls in the blue hour.
2. **Time runs unevenly.** Noon goes fast. Golden hour and dusk get 6 of the 15 minutes.
3. **Use the table in section 3**: 19 moments with light, shadow, saturation and lamps.
4. **Draw a smooth curve through it** (monotone cubic). Now it is straight lines with kinks.
5. **Go from orange to pink to violet to blue.** Straight from orange to blue turns grey.
6. **Give shadows their own blue-violet colour.** It needs another blend mode, no extra pass.
7. **Move the shadows**: left in the morning, down at noon, right in the evening. Always a bit down.
8. **Cap the length.** Even a 100 m tower throws at most about 32 m. Do not snap shadows to pixels.
9. **Lamps come on one by one** in about 75 seconds, just after sunset.
10. **Never black at night.** Keep about 42% of noon, and give cars and people a milder light.
11. **Add 1 step of noise** in the shaders against colour bands.
12. **Everyone computes the light from the shared day clock.** Nothing extra goes over the network.
13. **The map page gets a play button** and a slider without visible steps.

## How to read this

**V** = I read it on the source or in our files. **M** = I measured or calculated it. **S** = search summary only.
**I** = my own idea; numbers with this tag are starting values. Some pages were read through a tool that sums them up.

**Nothing here was drawn on screen yet.** The numbers were checked by calculation, not by eye.

## What we have now

| Fact                                                                                           | Tag  | Where                             |
| ---------------------------------------------------------------------------------------------- | ---- | --------------------------------- |
| `lightAt` has 9 moments with one colour and one darkness, and straight lines in between        | V    | `draw/art.ts`                     |
| A shadow is dark violet laid over the ground at 42%, also at midnight                          | V    | `uShade` in `draw/view.ts`        |
| The sun is fixed: 0.55 right, 0.65 down per metre. That is about 50 degrees high               | V, M | `uSun` in `draw/view.ts`          |
| Shadow length is squeezed: `70z / (70 + z)`. A 100 m tower gives 35 m                          | V, M | `SHADOW_VERTEX`                   |
| Wall light and hill light use a fixed sun too                                                  | V    | `BUILDING_VERTEX`, `fillLand`     |
| All lamps fade in together (`uGlow`). Windows already go on one at a time (`uLit`)             | V    | `draw/view.ts`, `draw/shaders.ts` |
| A day is 15 minutes, last call at 2 minutes left, night is a shop screen                       | V    | rows 16, 25, 84                   |
| The clock in the mockup counts down (2:41) and shows no hour. **So the hour may run unevenly** | V, I | `mockups/town-r2-landscape.webp`  |

## 1. How games do it

| Game                      | Real time for one day         | Day and night                                 | Tag                                                                       |
| ------------------------- | ----------------------------- | --------------------------------------------- | ------------------------------------------------------------------------- |
| GTA III, Vice City, SA    | 24 min                        | Even clock                                    | V [GTA Wiki](https://gta.fandom.com/wiki/Time)                            |
| GTA IV, V, Online         | 48 min                        | Even clock. Online: same time for all players | V same page                                                               |
| GTA 2                     | None                          | PC: pick "noon" or "dusk"                     | V [iGTA](https://www.igrandtheftauto.com/gta2/the-setting)                |
| Chinatown Wars            | Has a cycle, length not found | -                                             | S [WikiGTA](https://en.wikigta.org/wiki/Grand_Theft_Auto:_Chinatown_Wars) |
| **Stardew Valley**        | 14 min for 06:00 to 02:00     | You sleep through the rest. Closest to us     | V [Wiki](https://stardewvalleywiki.com/Day_Cycle)                         |
| Factorio                  | 7 min                         | 50% day, 20% dusk, 10% night, 20% dawn        | V [Wiki](https://wiki.factorio.com/Time)                                  |
| Don't Starve              | 8 min                         | Autumn: 8 parts day, 6 dusk, 2 night          | V [Wiki](https://dontstarve.wiki.gg/wiki/Day-Night_Cycle), split S        |
| Zelda: Ocarina of Time    | 2:30 day, 1:20 night          | Night runs twice as fast                      | V [Zelda Wiki](https://zeldawiki.wiki/wiki/Time)                          |
| Zelda: Breath of the Wild | 24 min                        | Night starts at 21:00                         | V same page                                                               |
| Project Zomboid           | 1 h or 1.5 h, sources differ  | Settings for length and darkness of the night | S [guide](https://projectzom.com/day-length.html)                         |

### Real values: Vice City, sunny

GTA has a table per weather and hour, blended in straight lines
(V, [re3 source](https://github.com/Nanoposan69/gta-re3-russian/blob/master/src/renderer/Timecycle.cpp)).
A line holds: ambient, direct light, sky, sun, three shadow strengths, fog, light on the ground, clouds, blur and water.

| Hour  | Ambient    | Direct light | Low sky     | Shadow | Light on ground |
| ----- | ---------- | ------------ | ----------- | ------ | --------------- |
| 00:00 | 55 55 45   | 255 255 255  | 5 5 5       | 200    | 1.0             |
| 06:00 | 90 90 90   | 255 255 255  | 200 144 85  | 140    | 0.75            |
| 07:00 | 90 90 90   | 255 255 255  | 187 146 116 | 100    | 0.5             |
| 12:00 | 125 120 85 | 255 255 255  | 90 200 255  | 150    | 1.0             |
| 18:00 | 125 120 85 | 255 255 170  | 165 159 146 | 120    | 0.5             |
| 19:00 | 125 120 85 | 215 125 147  | 165 155 130 | 110    | 0.75            |
| 20:00 | 75 75 75   | 242 212 202  | 165 155 130 | 100    | 1.0             |
| 22:00 | 75 75 75   | 242 222 222  | 66 66 64    | 160    | 1.0             |

V, [Vice City timecyc.dat](https://gta.fandom.com/wiki/Timecyc.dat/GTAVC). Lessons: the evening has a **pink step** at 19:00,
shadows are **weakest at dawn and dusk**, and night ambient is still 44% of noon (M).

| Game         | From its files                                                                              | Tag                                                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| San Andreas  | 8 moments: 00, 05, 06, 07, 12, 19, 20, 22. Low sky 200 144 85 at 06:00, 167 118 65 at 20:00 | V [file](http://gta.rockstarvision.com/files/timecycle/timecyc_PC.dat)                                                                               |
| GTA V        | 13 moments. Sun 1.0 0.30 0.0 at 06:00, 1.0 0.94 0.99 at 12:00, 1.0 0.19 0.0 at 20:00        | V, but a [modded file](https://github.com/HumanTree92/VENT_FiveM_ModPack)                                                                            |
| Stardew      | Darkness 0.30 at 18:00, 0.75 at 20:00, at most 0.93. Changes every frame                    | V [Game1.cs](https://github.com/veywrn/StardewValley/blob/master/StardewValley/Game1.cs)                                                             |
| Don't Starve | Day 255 230 158, dusk 150 150 150, night 0 0 0. Fades take 4, 6 and 8 s                     | V [script](https://github.com/penguin0616/dst_gamescripts)                                                                                           |
| RimWorld     | Shadows fade out between day and night, sweep from side to side, but **always point down**  | V [GenCelestial.cs](https://github.com/josh-m/RW-Decompile/blob/master/RimWorld/GenCelestial.cs)                                                     |
| Octopath II  | Day and night are run by the film timeline of Unreal                                        | S [interview](https://www.unrealengine.com/en-US/developer-interviews/octopath-traveler-ii-builds-a-bigger-bolder-world-in-its-stunning-hd-2d-style) |

### What players hate

- "The night is way too dark!" and "the nights are too long" (V, [Cities Skylines](https://steamcommunity.com/app/255710/discussions/0/517142892053260864/)).
- "The entire screen is black, you can't see anything." They ask for a brightness slider. Others like the dark
  (V, [Project Zomboid](https://steamcommunity.com/app/108600/discussions/0/691996029262765027/?ctp=3)).
- These are single posts, so they do not show how common it is.
- **Our answer (I):** a short night, a floor under the darkness, and a slider.

## 2. The real sky

| Moment          | Sun height    | Light             | Colour           | What you see from above (I)                              | Tag                                                                      |
| --------------- | ------------- | ----------------- | ---------------- | -------------------------------------------------------- | ------------------------------------------------------------------------ |
| Noon            | High          | -                 | 5,500 to 6,000 K | Bright roofs, short shadows, least colour                | V [colour](https://en.wikipedia.org/wiki/Color_temperature)              |
| Golden hour     | About 0 to 6° | -                 | About 3,500 K    | Orange roofs, violet streets with orange strips of light | V [golden hour](https://en.wikipedia.org/wiki/Golden_hour_(photography)) |
| Sunrise, sunset | 0°            | About 400 lux     | 1,850 to 2,000 K | Shadows melt away, neon starts                           | V colour, S [lux](https://en.wikipedia.org/wiki/Lux)                     |
| Civil twilight  | 0 to -6°      | Down to 3.4 lux   | Pink, violet (I) | Lamps come on                                            | V [twilight](https://en.wikipedia.org/wiki/Twilight), S lux              |
| Blue hour       | -4 to -8°     | -                 | Deep blue        | Warm pools on cool ground. **This is our mockup**        | V [blue hour](https://en.wikipedia.org/wiki/Blue_hour)                   |
| Nautical        | -6 to -12°    | Down to 0.008 lux | Dark blue (I)    | You read the street by its lights                        | V angle, S [lux](https://arxiv.org/pdf/1709.09558)                       |
| Full moon       | -             | 0.05 to 0.3 lux   | -                | Same                                                     | S [lux](https://en.wikipedia.org/wiki/Lux)                               |

- At golden hour shadows are longer and **less dark** (V, golden hour page).
- Shade looks blue because only the sky lights it (I). A clear blue sky is 15,000 to 27,000 K (V, colour page).

## 3. Colour

### Why a mix goes grey

I mixed orange (255 158 76, strength 0.150) half and half with night blue (102 122 242, strength 0.180). Strength is measured in Oklab (M).

| Way to mix | Halfway     | Strength |
| ---------- | ----------- | -------- |
| Plain RGB  | 178 140 159 | 0.053    |
| Linear     | 198 142 184 | 0.089    |
| Oklab      | 179 149 176 | 0.051    |

**Oklab alone does not save us.** It gives [even steps](https://bottosson.github.io/posts/oklab/) (V), but opposite colours still cross grey.
A hand-picked colour in between does work. A [pixel art guide](https://www.spritecook.ai/blog/pixel-art-day-night-cycle-color-lookup-table) does the same with a blue hour row (V).

| Way                         | Verdict (I)                                           |
| --------------------------- | ----------------------------------------------------- |
| Few moments, straight lines | What we have. Kinks                                   |
| **Many moments, curve**     | **Take this.** Smooth, easy to tune, almost free      |
| Oklab between moments       | Not needed: the moments lie close together            |
| Lookup texture              | Maybe later. Costs a pass, and also changes the lamps |

### Our table

These multiply our colours just like `uTint` does now. Noon stays close to today. The values are I.
**Shadow** is ground in the shade; equal to light means no shadow to see. **Bright** is compared to noon (M).

| Hour  | Moment       | Light          | Shadow         | Saturation | Lamps | Bright | Real minute |
| ----- | ------------ | -------------- | -------------- | ---------- | ----- | ------ | ----------- |
| 00:00 | Midnight     | 0.56 0.56 0.92 | 0.48 0.48 0.84 | 0.80       | 1.00  | 42%    | map page    |
| 04:30 | Late night   | 0.56 0.56 0.92 | 0.48 0.48 0.84 | 0.80       | 1.00  | 42%    | map page    |
| 05:30 | First light  | 0.66 0.62 0.98 | 0.63 0.60 0.96 | 0.84       | 0.88  | 46%    | map page    |
| 06:00 | Pink dawn    | 0.86 0.70 0.92 | 0.86 0.70 0.92 | 0.92       | 0.68  | 53%    | 0.0         |
| 06:30 | Sunrise      | 1.10 0.82 0.82 | 1.06 0.80 0.84 | 1.00       | 0.44  | 62%    | 0.6         |
| 07:00 | Golden       | 1.30 1.02 0.84 | 0.94 0.80 0.90 | 1.05       | 0.18  | 76%    | 1.2         |
| 08:00 | Morning      | 1.40 1.24 1.06 | 0.86 0.82 0.92 | 1.04       | 0.00  | 89%    | 2.2         |
| 10:00 | Late morning | 1.43 1.37 1.27 | 0.86 0.86 0.94 | 1.00       | 0.00  | 98%    | 3.4         |
| 12:45 | Noon         | 1.44 1.41 1.34 | 0.86 0.88 0.95 | 1.00       | 0.00  | 100%   | 4.8         |
| 15:30 | Afternoon    | 1.45 1.37 1.24 | 0.86 0.86 0.94 | 1.00       | 0.00  | 98%    | 6.3         |
| 17:00 | Warm         | 1.46 1.27 1.04 | 0.87 0.81 0.94 | 1.04       | 0.02  | 91%    | 7.5         |
| 18:00 | Golden hour  | 1.44 1.12 0.84 | 0.92 0.76 0.94 | 1.08       | 0.14  | 83%    | 8.6         |
| 18:30 | Deep orange  | 1.38 0.98 0.74 | 0.98 0.74 0.90 | 1.10       | 0.28  | 74%    | 9.4         |
| 19:00 | Sunset       | 1.24 0.84 0.74 | 1.06 0.76 0.82 | 1.08       | 0.46  | 65%    | 10.4        |
| 19:20 | Pink         | 1.08 0.76 0.80 | 1.06 0.75 0.81 | 1.04       | 0.62  | 59%    | 11.0        |
| 19:45 | Violet       | 0.90 0.69 0.90 | 0.90 0.69 0.90 | 0.98       | 0.78  | 53%    | 11.8        |
| 20:15 | Blue hour    | 0.74 0.63 0.96 | 0.74 0.63 0.96 | 0.92       | 0.90  | 48%    | 12.6        |
| 21:00 | Night falls  | 0.62 0.58 0.95 | 0.57 0.53 0.90 | 0.85       | 0.98  | 44%    | 13.6        |
| 22:00 | Night        | 0.57 0.56 0.93 | 0.49 0.48 0.85 | 0.81       | 1.00  | 42%    | 14.5        |

Checks (M): the colour never goes grey between sunset and night (0.063 at the lowest; without the steps in between 0.048).
The fastest change on a mid-grey surface is one 8-bit step per 1.1 seconds.

```ts
/** Slope at every moment of column k. Zero at a top or dip, so it never overshoots. The day goes round. */
function slopes(sky: number[][], k: number): number[] {
  const n = sky.length;
  const row = (i: number) => sky[(i + n) % n]!;
  const hours = (i: number) => (row(i + 1)[0]! - row(i)[0]! + 24) % 24;
  const rise = (i: number) => (row(i + 1)[k]! - row(i)[k]!) / hours(i);
  return sky.map((_, i) => {
    const [a, b] = [rise(i - 1), rise(i)];
    if (a * b <= 0) return 0;
    const [w1, w2] = [2 * hours(i) + hours(i - 1), hours(i) + 2 * hours(i - 1)];
    return (w1 + w2) / (w1 / a + w2 / b);
  });
}
/** From y0 to y1 with t from 0 to 1. m0 and m1 are the slopes times the hours in between. */
const curve = (y0: number, m0: number, y1: number, m1: number, t: number) =>
  y0 * (2 * t ** 3 - 3 * t * t + 1) +
  m0 * (t ** 3 - 2 * t * t + t) +
  y1 * (3 * t * t - 2 * t ** 3) +
  m1 * (t ** 3 - t * t);
```

Work out the slopes once. After that it is 8 curves a frame. Background: [monotone cubic](https://en.wikipedia.org/wiki/Monotone_cubic_interpolation) (S).

### Coloured shadows, red cars, no bands

- **Shadows:** multiply the ground by `shadow / light`. Blue goes up to 1.22 there (M), and a plain multiply stops at 1.
  Use `gl.blendFunc(gl.DST_COLOR, gl.SRC_COLOR)`: that is 2 x source x ground
  (formula V, [MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/blendFunc)). The shader writes `0.5 * shadow / light`.
  Tree shadows have their own fixed colour in the sprite shader and need the same change.
- **Red cars:** at night a red car has contrast 1.53 with asphalt. With `mix(light, vec3(0.80), 0.5 * lamps)` for cars and people it is 1.84 (M).
  Do not lower their saturation. Same idea elsewhere: ["The place darkens; the people do not"](https://blakecrosley.com/blog/pixel-art-light-weather-time) (V).
- **No bands:** add noise of at most 1 step before the colour is stored
  (V, [Wronski](https://bartwronski.com/2016/10/30/dithering-part-three-real-world-2d-quantization-dithering/)):
  `colour.rgb += (fract(52.9829189 * fract(0.06711056 * x + 0.00583715 * y)) - 0.5) / 255.0`, with x and y the canvas pixel. Keep it still (I).

## 4. Shadows

**The sun stays at the top of the screen.** People expect light from above. Maps lit from below make hills look like holes
(V, [study](https://repository.up.ac.za/handle/2263/68222)). Around 15:30 it looks much like today.

```ts
/** Shadow per metre of height: x is right, y is down. */
function sunAt(hour: number): [number, number] {
  const u = Math.max(-1, Math.min(1, (hour - 12.75) / 6.25)); // -1 sunrise, 1 sunset
  return [1.7 * u, 0.5 - 0.2 * u * u];
}
// In the shader, s = length of that vector: z = C * z / (C + z), with C = 70 / (1 + (s / 1.2)²)
```

| Hour         | Vector     | House 6 m | Shop 12 m | Flat 30 m | Tower 100 m |
| ------------ | ---------- | --------- | --------- | --------- | ----------- |
| Now, all day | 0.55 0.65  | 4.7 m     | 8.7 m     | 17.9 m    | 35.1 m      |
| 06:30, 19:00 | ±1.70 0.30 | 8.2 m     | 13.6 m    | 22.4 m    | 32.1 m      |
| 10:00, 15:30 | ±0.75 0.46 | 4.7 m     | 8.3 m     | 15.9 m    | 27.5 m      |
| 12:45        | 0.00 0.50  | 2.7 m     | 5.0 m     | 10.0 m    | 18.7 m      |
| 18:00        | 1.43 0.36  | 7.3 m     | 12.4 m    | 21.3 m    | 32.2 m      |

All M. Without the cap the tower would reach 170 m at sunset.

| Point    | Do this (I)                                                                                             |
| -------- | ------------------------------------------------------------------------------------------------------- |
| Fade     | Comes from the table: shadow and light become equal at 19:45                                            |
| Moon     | Fixed vector 0.45 0.55, about 14% darker than the light (M). Swap between 19:45 and 20:15, and at 06:00 |
| Softness | Keep hard edges, they fit pixel art. At night a small dark spot under cars and people                   |
| Walls    | `0.80 + 0.26 * dot(wall, sun)` instead of fixed numbers. The sun part goes to 0 at dusk                 |
| Hills    | Store the slope (2 numbers) in the texture, not finished light. The shader does the rest                |

**Shimmer.** The fastest shadow is at noon: 0.09 m/s for a shop, 0.35 m/s for a 100 m tower. One 0.25 m pixel takes 2.7 s and 0.7 s (M).

- Snapping in fixed steps shows. Another game tried 0.25° and saw ticks (V, [OpenEnroth-VR](https://github.com/Gilleece/OpenEnroth-VR/pull/113)).
- That is a problem of shadow textures. Ours are real shapes, so let them move freely (I).
- If it still bothers: round so that a tall tower moves one pixel at a time (I).

## 5. Lights at night

**Street lamps.** UK lamps go on at 35 lux and off at 18 lux (V, [Cornwall](https://www.cornwall.gov.uk/transport-parking-and-streets/roads-highways-and-pavements/streetlighting/)).
That is about 15 minutes after sunset (M). In GTA III every car picks its own minute between 20:00 and 21:00
(V, [Automobile.cpp](https://github.com/Nanoposan69/gta-re3-russian/blob/master/src/vehicles/Automobile.cpp)). Ours:

```glsl
float from = 0.50 + 0.28 * dice;  // dice: a fixed random number per lamp
float on = smoothstep(from, from + 0.03, uLamps) * mix(0.6, 1.0, uLamps);
```

First lamp at about 19:05, last at about 19:45: **75 seconds** of real time (M).

**Windows and signs**, share that is lit. All I; I found no measured numbers per hour. In Manhattan single windows differ
every night, but homes and offices as a group are regular (S, [Dobler 2015](https://doi.org/10.1016/j.is.2015.06.002)).

| Hour  | Homes | Offices | Shops      | Clubs, bars | Neon |
| ----- | ----- | ------- | ---------- | ----------- | ---- |
| 06:00 | 15%   | 5%      | 5%         | 10%         | 50%  |
| 07:30 | 30%   | 25%     | 20%        | 0%          | 0%   |
| 12:00 | 3%    | 30%     | 60%, faint | 0%          | 0%   |
| 17:30 | 12%   | 55%     | 85%        | 20%         | 30%  |
| 19:00 | 35%   | 45%     | 90%        | 60%         | 80%  |
| 20:15 | 55%   | 25%     | 85%        | 95%         | 100% |
| 22:00 | 45%   | 10%     | 35%        | 100%        | 100% |
| 03:00 | 5%    | 4%      | 5%         | 60%         | 80%  |

| Light          | Rule (I)                                                                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Head lights    | On per car when `lamps > 0.35 + 0.25 * dice`. A flat cone in two steps                                                                        |
| Brake lights   | Always work. Small glow by day, bigger at night                                                                                               |
| Traffic lights | Always on. Glow on the ground only at night. Police lights always at full strength                                                            |
| Neon           | Steady, with a slow pulse under 10%                                                                                                           |
| Fire in barrel | Always on. Size and strength wobble about 8%                                                                                                  |
| **Limit**      | Nothing big flashes more than 3 times a second (V, [WCAG](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)) |

**On a phone outdoors.** Contrast with asphalt, for a phone of 800 nits that reflects 4.5% (both assumed), M:

| What                | Indoors, 500 lux | Shade outdoors, 10,000 lux |
| ------------------- | ---------------- | -------------------------- |
| Pavement at noon    | 3.8              | 1.6                        |
| Pavement at night   | 2.2              | **1.1**                    |
| Lit window at night | 27               | 3.5                        |

So outdoors **the ground nearly disappears at night, but lights stay visible**. Reading text in sun takes about 5
(V, [Orient Display](https://orientdisplay.com/knowledge-base/specifying-and-sourcing/specifying-brightness-and-sunlight-readability/)). What to do (I):

1. Never go below the midnight row. Add a brightness slider, 80 to 160%, that lifts the night most.
2. Put lights where players must look: corners, doors, pickups.
3. A faint light round your own player, 7 m wide, and a thin light edge on cars and people. Only at night.
4. The HUD never follows the light of the day.

## 6. The orange

| Source                         | Red divided by blue | Tag                                                                           |
| ------------------------------ | ------------------- | ----------------------------------------------------------------------------- |
| Our light now, at 18:30        | 1.39                | M                                                                             |
| Vice City, 19:00, direct light | 1.46, more pink     | M                                                                             |
| Pixel game, evening            | 1.67                | M, from [Crosley](https://blakecrosley.com/blog/pixel-art-light-weather-time) |
| **Our new peak, 18:30**        | **1.86**            | M                                                                             |

- Up to about 2.0 it should read as light, above that as a filter (I, test by eye).
- Orange light **next to** violet shade looks real. Orange everywhere looks fake (I).
- Keep the peak short: 18:00 to 19:10 is about 2 minutes (M). Lamps, neon and HUD stay out of it.

**Weather** (I). `mute` is 0 for clear, 0.3 some clouds, 0.8 overcast, 0.9 rain or fog. Drawing it is for `33-weather.md`.

```ts
const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b;
light = mix(light, [grey * 0.96, grey * 0.98, grey * 1.06], 0.75 * mute) * (1 - 0.2 * mute);
shadow = mix(shadow, light, 0.85 * mute); // almost no shadows
lamps = Math.min(1, lamps + 0.25 * mute); // lamps come on earlier
```

| Effect                | How (I)                                                                                                     |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| Water                 | The wave flecks exist. Make them orange, and more of them, from 17:30 to 19:15                              |
| Glass towers          | Sun side only: a few random panes flash gold                                                                |
| Light down the street | Free. At sunset a 12 m shop shades only 2.4 m of an east-west street (M). North-south streets lie in violet |

## 7. Inside, metro and stations

| Place                 | Light                                                                               | Tag |
| --------------------- | ----------------------------------------------------------------------------------- | --- |
| Metro and halls       | Own fixed light 1.12 1.04 1.00, city above nearly black (row 177). Already built    | V   |
| Rooms, later (row 28) | Own light. Shop 1.15 1.05 0.90, office 1.05 1.10 1.12, bar 0.90 0.65 0.85           | I   |
| Elevated station      | Follows the sun, plus own lamps when `lamps > 0.3`                                  | I   |
| Windows and doors     | By day a patch of outside light on the floor. At night a warm wedge on the pavement | I   |

**Eyes that adjust.** Real eyes need seconds for light and much longer for dark (S, [Wikipedia](https://en.wikipedia.org/wiki/Adaptation_(eye))).
In an action game keep it short (I):

| Move           | Timing                                                                |
| -------------- | --------------------------------------------------------------------- |
| Between floors | Fade of 250 ms. This is all you get at night or with "reduce flashes" |
| Going out, day | Start 25% too bright, normal after 500 ms                             |
| Going in, day  | Start 20% too dark, normal after 700 ms                               |

## 8. Time in the game

Run the same smooth curve through these 7 points (I):

| Real minute | 0     | 2         | 7     | 9           | 11    | 13        | 15    |
| ----------- | ----- | --------- | ----- | ----------- | ----- | --------- | ----- |
| Hour        | 06:00 | 07:45     | 16:30 | 18:15       | 19:20 | 20:30     | 22:30 |
| Moment      | Dawn  | Gold ends | Warm  | Golden hour | Lamps | Last call | End   |

| Part (M)  | Dawn    | Bright day | Golden hour | Dusk    | Night   |
| --------- | ------- | ---------- | ----------- | ------- | ------- |
| Real time | 2.2 min | 5.3 min    | 2.9 min     | 3.2 min | 1.4 min |

The pace goes from 0.5 hours a minute at dusk to 2.1 at noon (M). Traffic, trams and jobs keep using **real seconds**.
Only light, windows and who is on the street use the hour.

| Case                    | What happens (I)                                                                    |
| ----------------------- | ----------------------------------------------------------------------------------- |
| Co-op, joining mid-day  | Everyone computes the hour from the shared day clock, so the light is right at once |
| Your clock is a bit off | Slide to the right time in 2 seconds, never jump                                    |
| Paused                  | Solo menu, or waiting for the owner: the light stands still. Fires and neon go on   |
| Day end                 | "End day" early: the rest runs by in 4 seconds. Next morning fades in from black    |

**Map page** (I). The slider now has steps of 15 minutes (V). Make it 0.01 hour. Add play and pause at 1x (a real day), 10x and 60x.
Add jump buttons: dawn, noon, golden hour, blue hour, night. Show the hour and the real minute. Keep 19:30 as the start.

## 9. Cost

| Number                   | Size | Used by                                    | Second pass |
| ------------------------ | ---- | ------------------------------------------ | ----------- |
| Light, saturation, lamps | 5    | All shaders (`uTint`, `uDark` and one new) | No          |
| Shadow divided by light  | 3    | Shadows, tree shadows                      | No          |
| Sun vector and cap       | 3    | Shadows, walls, hills                      | No          |
| Windows lit, by kind     | 4    | Buildings, solids                          | No          |
| Milder light             | 3    | Cars and people                            | No          |

So about 18 numbers a frame and **no second pass**. Not measured on a phone yet.

| Part (I)                                   | Low          | Mid        | High                            |
| ------------------------------------------ | ------------ | ---------- | ------------------------------- |
| Table, coloured moving shadows, noise      | Yes          | Yes        | Yes                             |
| Pools of light                             | Street lamps | All        | All                             |
| Head light cones                           | Own car      | Nearest 12 | All on screen                   |
| Glints                                     | No           | Water      | Water and glass                 |
| Soft glow round neon (needs a second pass) | No           | No         | Later, at a quarter of the size |

The sky is cheap. Pools of light on top of each other are likely the costly part (I).

**Order of work (I):** 1. table, curve and play button, then tune together. 2. Coloured moving shadows, walls, hills.
3. Lamps one by one, windows by kind. 4. Milder light, slider, noise. 5. Weather, glints, insides.

## Not found, or not sure

- The original numbers of **GTA III and GTA V**. Vice City and San Andreas are used instead; the GTA V file is a mod.
- Day length in **Chinatown Wars** and Cities Skylines, and measured **lit windows per hour**.
- Whether our orange looks right, and how it reads in the sun. Only a test on a phone can tell.
- **Cars, people and walls** in a building's shadow do not get darker, because shadows are drawn under them. This plan does not fix that.
