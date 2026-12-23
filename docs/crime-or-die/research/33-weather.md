# 33. Weather, seen from above

How rain, snow and fog can look right with our camera. Research date: 2026-12-23. Nothing here is decided or built.

## Recommendation (start here)

1. **Rain falls away from you, not down the screen.** Every streak points to one spot. Without wind that is the middle of the screen.
2. **Wind and driving move that spot.** One formula does it all: section 2.
3. **Most of the rain is on the ground**: dark wet asphalt, puddles, rings, brighter light pools. Keep the streaks thin.
4. **Snow drifts sideways more than it falls.** White cover grows: grass and roofs first, driving lanes last and never fully.
5. **Fog lies low and leaves a clear circle round the player.** Tall roofs stick out. Lamps and police lights shine through.
6. **Three fogs**: half the picture is gone at about 42 m (medium) and 20 m (dense). Light fog never hides half.
7. **Draw drops as thin quads with the depth test.** Every roof then hides the rain below it, for free.
8. **Put wetness, snow and fog in the shaders we have.** No full-screen pass.
9. **Inside: nothing falls and no fog. In the metro: no weather and no weather sound.** On a tram or bus you still see and hear it.
10. **Weather comes from the seed and the clock.** All players see the same, with no network traffic.
11. **Small effect on play**: grip 85% in rain, 65% on snow. Police see less in fog, just like you.
12. **First**: overcast, drizzle, rain, light and medium fog. **Then**: snow, thunderstorm, dense fog. **Leave out**: ash, sandstorm, hurricane, blizzard.
13. **Always offer** a weather slider (100, 50, 0%) and a switch for flashes. Players of other games ask for them.
14. Not measured on a phone yet. Do that before the second group.

## Weather kinds, what is drawn, what it costs

Cost is an estimate (I): **S** = extra sums in a shader we already run. **M** = an extra draw call or more blending.

| Kind           | On the ground                       | In the air                         | Light                       | Cost  | When   |
| -------------- | ----------------------------------- | ---------------------------------- | --------------------------- | ----- | ------ |
| Overcast       | Big soft cloud shadows that drift   | Nothing                            | Softer shadows              | S     | First  |
| Drizzle        | Darker road, few rings              | 200 faint streaks                  | Light pools 1.2x brighter   | S + M | First  |
| Rain           | Dark road, puddles, rings, drips    | 600 streaks, spray behind cars     | Pools 1.5x, stretched       | S + M | First  |
| Thunderstorm   | Big puddles, many rings             | 900 streaks, more wind             | One soft flash now and then | S + M | Second |
| Light fog      | A little pale                       | Slow banks                         | Small halos                 | S     | First  |
| Medium fog     | Pale from 22 m                      | Slow banks, high roofs clear       | Halos, headlights help      | S     | First  |
| Dense fog      | Clear circle of about 20 m          | Thick banks, only tall roofs clear | Big halos                   | S     | Second |
| Snow           | White, grey lanes, tracks           | 250 to 500 drifting flakes         | Brighter at night           | S + M | Second |
| Slush, melting | Patches, wet road, drips from roofs | Nothing                            | As after rain               | S     | Second |
| Windy          | Trees move, litter rolls            | At most 40 leaves or papers        | None                        | M     | Later  |

**Tags.** **V** = read on a source (link) or in our own files. **M** = calculated by me, or worked out from our code.
**I** = my own idea; such numbers are starting values. **S** = search summary only. Web pages came through a tool that sums them up. **Not done:** I read the code of the proof of concept, but did not see it on a screen. I measured nothing on a phone.

## 0. What we have now

Our camera, from `draw/view.ts` and `draw/shaders.ts` (M):

- The lens is 0.645 at the default lean of 45%. Camera height `E` = view height / 2 / 0.645.
- Walking view of 55 m (file 32): `E` = 43 m. Driving view of 150 m: `E` = 116 m. The game's own heights are not decided.
- A phone of 844 x 390 points draws 422 x 195 = 82,290 pixels. That is 3.5 pixels per metre when walking.
- Tall things are squeezed: `h = cap * z / (cap + z)` with `cap = 0.82 * E`. So nothing rises above the camera.

### The proof of concept, judged honestly

Branch `t3/crime-or-die-custom-map-research`: `draw/weather.ts`, `weathered` in `draw/shaders.ts`, `map/weather.ts`, `map-from-sketch.md`. What the code does is V. The verdict is I.

| Part           | What the code does                                          | Verdict                                                                           |
| -------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Rain streaks   | Lines slide from top to bottom with a fixed slant           | **Wrong.** This is the weird part. It is rain on a window, not from above         |
| Zooming        | Line width follows the zoom, the pattern hangs on the map   | **Wrong.** 3 km from the centre, 1% zoom shifts it 46 lines (M). I expect flicker |
| Rings of drops | Painted over the finished picture, placed by the land below | **Wrong.** They can appear on roofs and walls                                     |
| Snowfall       | 3 layers of square flakes, from top to bottom               | **Half.** Layers are good, the direction is not                                   |
| Wet ground     | 24% darker, puddles from noise on roads and pavement        | **Keep.** The best part                                                           |
| Snow cover     | White on top faces, less on roads and steep rock            | **Keep**, but let it grow slowly. It also whitens cars and people: change that    |
| Fog            | A flat layer, a bit clearer in the middle                   | **Half.** The clear middle is right. Roofs should stick out                       |
| Lightning      | At most one flash per 6 s, 34% white, fades in 0.7 s        | **Nearly right.** Softer, and with a switch                                       |
| Place          | A full-screen square. It knows no roofs, rooms or metro     | **Wrong for the game.** Section 6                                                 |
| Grip           | Rain 72%, storm 58%, snow 38%                               | **Too slippery** for thumbs on a phone                                            |

## 1. How other games do it

| Game                | What they do                                                                                                                                                                                                                                       | Lesson for us                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| GTA 1 and 2         | No source found on rain, snow or fog. A fan wiki only says every GTA has cloudy weather ([V][gtw]). Also nothing found for Zelda and Running with Rifles                                                                                           | No example to copy                                |
| Chinatown Wars      | Two strengths of rain, storms, fog. People run for cover ([V](https://gamrconnect.vgchartz.com/thread/57592/kikizocoms-grand-theft-auto-china-wars-preview/)). Umbrellas and nice lightning ([V](https://gamingtarget.com/article.php?artid=9673)) | People who react sell the weather                 |
| San Andreas, IV     | Fewer people and cars in heavy rain ([V][gtw])                                                                                                                                                                                                     | Easy, and saves work for the phone                |
| Hotline Miami 2     | Rain is a switch in the level editor, only for looks ([S](https://hotlinemiami.fandom.com/wiki/Level_Editor))                                                                                                                                      | Mood without rules is fine                        |
| Project Zomboid     | Rain and fog only outside ([S](https://pzwiki.net/wiki/Rain)). Full fog cuts zombie sight from 20 to 13 ([V](https://pzfans.com/how-does-fog-affect-zombie-vision-and-how-to-make-it-go-away/))                                                    | Fog works both ways                               |
| RimWorld            | Aim: fog 50%, rain 80%. Walking in hard snow: 80% ([V](https://rimworldwiki.com/wiki/Weather))                                                                                                                                                     | Small, clear numbers                              |
| Stardew Valley      | Drops stop where they meet the ground ([V][ffo], a player). A slider for snow ([V][sdv])                                                                                                                                                           | The landing matters more than the falling         |
| Factorio            | Rain on one planet. The makers planned to change the rain in front ([V](https://factorio.com/blog/post/fff-413))                                                                                                                                   | Hard for them too                                 |
| Diablo IV           | Characters get wet and dry off inside ([V](https://news.blizzard.com/en-gb/article/23964183/peeling-back-the-varnish-the-graphics-of-diablo-iv))                                                                                                   | Inside must feel dry                              |
| Foxhole             | Snowstorm: you see 25 to 50 m, white fog further on. Rain: puddles and mud, no less sight ([V](https://foxhole.wiki.gg/wiki/Weather))                                                                                                              | Rain need not cost sight. Announce bad weather    |
| Cities: Skylines II | White roofs next to green gardens, white moving cars ([V][cs2])                                                                                                                                                                                    | Cover everything, but not moving cars             |
| Frostpunk           | A map of snow height, a mask for streets and heat. Feet draw into it ([V](https://www.intel.com/content/dam/develop/external/us/en/documents/intel-gpaa-assists-snow-simulation-in-frostpunk.pdf))                                                 | Too heavy: almost 3 ms on built-in Intel graphics |

### What players complain about

| Complaint                                                                                                    | Tag                                                                           | What we do                         |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- | ---------------------------------- |
| Factorio: "the 'angle' of the rain is wrong, which breaks the perspective"                                   | [V][ffo]                                                                      | Streaks to one spot                |
| Zomboid: in thick fog "driving is all but impossible", "Headlights seem to have no effect"                   | [V](https://steamcommunity.com/app/108600/discussions/0/581680338186693919/)  | Bigger circle at speed, real beams |
| Zomboid: always foggy, and the setting "did nothing"                                                         | [V](https://steamcommunity.com/app/108600/discussions/2/595136999981118478/)  | Rare, short, a slider that works   |
| Zomboid: "when I'm inside a building, I can see snow and rain everywhere on my screen"                       | [V](https://steamcommunity.com/app/108600/discussions/0/1744479698793083562/) | Section 6                          |
| Stardew: blowing leaves and snow, for someone with motion sickness                                           | [V][sdv]                                                                      | Few leaves, reduced motion         |
| Against the Storm: "let me turn it off so I don't have to watch raindrops fall". Flashes pulse even when off | [V](https://steamcommunity.com/app/1336490/discussions/0/3825289217676992765) | 0% is really 0. Off is really off  |
| RimWorld: a mod exists that removes every weather picture                                                    | [V](https://github.com/YipNZ/RemoveWeatherOverlays)                           | Build that switch in               |

The maker of the rain in Remember Me says the same about a flat rain layer: look down, and the rain seems to fall along the ground ([V][l2a]).

## 2. Rain

You hang above the street and look down. A drop falls away from you, and far things move to the middle. So drops move **to the middle** and get smaller. In the middle you see dots, at the edge you see lines.

```text
E = camera height      h = height of the drop (squeezed)     P = its spot on the map, from the camera
v = falling speed      w = wind      c = camera speed        L = length of the streak in the air

S       = P * E / (E - h)              where you see the drop, in metres at street level
S0      = E * (w - c) / v              the one spot all streaks point to
dS/dt   = (S0 - S) * v / (E - h)       its movement on the screen
length  = |S0 - S| * L / (E - h)       length of the streak on the screen
```

I checked this with drops at three heights, standing still and driving, against the real projection: it fits (M). **`S0` does not depend on the height of the drop**, so one spot is right for all of them.

| Walking view, v = 9 m/s | `S0` from the middle (M)   | What you see                          |
| ----------------------- | -------------------------- | ------------------------------------- |
| No wind, standing still | 0                          | A quiet star of short lines           |
| Wind 3 m/s              | 14 m, half way to the edge | The star sits off centre              |
| Wind 8 m/s              | 38 m, outside the screen   | Slanting lines, nearly side by side   |
| Driving 15 m/s          | 71 m behind you            | Rain comes at you, like in a real car |

- **Always add 2 to 4 m/s of wind.** A perfect star round the player looks like a warp tunnel (I). Big drops really fall at about 9 m/s ([V][l2a]).
- With `L` = 1.4 m a streak half way up is 1 pixel long near the middle, 6 at the top edge and 15 in the corner (M, walking).
- Keep the view free (I): one pixel wide, opacity 0.15 to 0.35, fade near the camera and within 6 m of the player.

### Drawing the drops

- One draw call: a square, copied 200 to 900 times. The spot comes from the copy number, so no buffer to fill.
- Depth test on, depth writing off, blending on. After buildings and solids.
- About 42% of the copies are on the screen at one time (M). 600 copies give about 250 lines.
- Scale the rain box **and** `v` with `E`. Then rain looks as busy on foot as in a fast car, and calmer at speed.
- Never use the map position in the pattern. Add up the movement per frame (`uScroll`). That cures the zoom problem.

```glsl
// RAIN_VERTEX: a sketch, not compiled. aCorner runs from -0.5 to 0.5. Uses COMMON and hash().
uniform vec2 uBox;     // metres of street on the screen, a bit more than fits
uniform vec2 uScroll;  // adds up (wind - camera speed) * dt / uBox, kept from 0 to 1
uniform vec2 uSlip;    // (wind - camera speed) / v
uniform vec2 uPixel;   // one game pixel: 2 / canvas size
uniform float uFall, uLong;  // adds up v * dt / top, kept from 0 to 64; and the length in the air
out float vFade;
void main() {
  float top = uEye.z * 0.78;
  float n = hash(ivec2(gl_InstanceID, 1), 1) + uFall;
  int turn = int(floor(n)) & 63;                  // a new spot after every fall
  vec2 dice = vec2(hash(ivec2(gl_InstanceID, turn), 2), hash(ivec2(gl_InstanceID, turn), 3));
  vec2 p = (fract(dice + uScroll) - 0.5) * uBox;  // from the camera
  float h = top * (1.0 - fract(n)), hTail = min(h + uLong, uEye.z * 0.9);
  vec2 a = p * uZoom / (uEye.z - h);
  vec2 b = (p - uSlip * (hTail - h)) * uZoom / (uEye.z - hTail);
  vec2 along = normalize((b - a) / uPixel + vec2(1e-4, 0.0));
  vec2 at = mix(a, b, aCorner.y + 0.5) + vec2(-along.y, along.x) * uPixel * aCorner.x;
  vFade = (1.0 - smoothstep(0.62, 0.78, h / uEye.z)) * smoothstep(0.0, 6.0, length(p));
  float w = uEye.z - h, near = uEye.z * 0.08, far = uEye.z * 1.05 + 700.0;  // as in lift()
  gl_Position = vec4(at.x * w, -at.y * w, (far + near) / (far - near) * w - 2.0 * far * near / (far - near), w);
}
```

### On the ground

| Thing             | How (numbers are I)                                                                            | Why                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Wet surfaces      | Colour x `mix(1.0, 0.72, wet)`. Asphalt, stone, roofs full. Grass half. Water not              | Remember Me goes down to 0.3 ([V][l2b]). Our dusk is dark already |
| Puddles           | Noise, plus the kerb side of the road. Hard pixel edge                                         | Last to fill and last to dry ([V][l2b])                           |
| Rings             | One per cell of 1.6 m, 3 steps in 0.45 s. On roofs only dots                                   | A ring of 1.1 m is 4 pixels. Smaller is hard to see (M)           |
| Drop and ring     | Do **not** link them                                                                           | Two loose systems are simpler, and that is enough ([V][l2a])      |
| Light pools       | 1.5x as strong                                                                                 | We have the pools already: most mood for the least work           |
| Stretched lights  | Stretch each pool along the line to the middle: `1 + 0.9 * distance / E`                       | See below                                                         |
| Drips             | Dots on the ground along edges of roofs, shelters, elevated railway. Until 60 s after the rain | No falling drop needed                                            |
| Spray behind cars | 2 pale puffs per car above 8 m/s, 0.4 s, at most 60                                            | Shows speed and a wet road                                        |
| Wipers            | A line of 1 pixel that jumps between 2 places. No drops on the lens: they block the view       | A windscreen is about 4 x 2 pixels (M). Last on the list          |

**Why lights stretch to the middle.** The lamp is at `P * E / (E - z)`. Its mirror image in the road is at `P * E / (E + z)`. Both lie on the line to the middle (M). Shine that runs straight down the screen would be wrong, just like the rain.

```glsl
// In GROUND_FRAGMENT: a sketch, not compiled. smoothNoise: the proof of concept has one, called drift.
// uWet, uPools, uRain run from 0 to 1. soak: 1 asphalt, 0.5 grass, 0 water. open: 0 under a roof.
c *= mix(1.0, 0.72, uWet * soak);
float low = hash(ivec2(floor(vPos / 0.5)), 60) * 0.25 + smoothNoise(vPos / 7.0) * 0.75;
c = mix(c, vec3(0.25, 0.31, 0.44), (road ? step(1.0 - 0.38 * uPools, low) : 0.0) * 0.5 * seen(1.0));
ivec2 cell = ivec2(floor(vPos / 1.6));
float age = uTime * 2.2 + hash(cell, 61) * 9.0;
float hit = step(1.0 - 0.6 * uRain, hash(cell + int(floor(age)) * 7, 62));
float ring = abs(length(fract(vPos / 1.6) - 0.5) - floor(fract(age) * 3.0) * 0.17);
c += vec3(0.16, 0.19, 0.24) * hit * step(ring, 0.07) * (1.0 - fract(age)) * seen(0.4) * open;
```

- **Drizzle** (I): 200 copies, rings in 10% of the cells, wet only to 0.6 after 90 s, no puddles, wind 1 to 2 m/s.
- **Rain** (I): 600 copies, 35%, wet after 40 s, puddles after 60 s, wind 3 m/s.
- **Heavy rain, storm** (I): 900 copies, 60%, wet after 20 s, puddles after 30 s, wind 5 to 8 m/s.
- **Lightning** (I): one flash of 0.3 s, thunder 1 to 4 s later, at least 8 s between flashes. Swing the shadows with `uSun` at that moment. It is only a picture and a sound: it never hits a player.

## 3. Snow

The same code as rain, with a falling speed of 1.2 m/s (I).

- With only 1 m/s of wind, `S0` lies 36 m away, outside the top edge (M). **So snow drifts across the screen** and makes no star.
- Flakes are dots of 1 pixel, close to the camera 2 or 3. High ones move faster by themselves.
- Let each flake swing 0.4 m, once per 2 to 3 s. Fade flakes to 40% at 25 m/s, or driving gives a white curtain (I).

### Cover that grows

```glsl
// uSnow: 0 to 1. start: when this surface turns white. most: the whitest it gets. up: 1 on top faces, 0 on walls.
float grain = smoothNoise(p / 6.0) * 0.6 + hash(ivec2(floor(p * 2.0)), 63) * 0.4;
c = mix(c, vec3(0.62, 0.67, 0.77), up * most * smoothstep(0.0, 0.25, (uSnow - start) * 1.6 - grain * 0.5));
```

| Order | Surface (all I)                   | `start` | `most` | Note                                          |
| ----- | --------------------------------- | ------- | ------ | --------------------------------------------- |
| 1     | Grass, parks, fields, tree tops   | 0.00    | 0.95   | Must join in: see Skylines II                 |
| 1     | Roofs, canopies, containers       | 0.05    | 0.90   | Nobody walks there                            |
| 2     | Parked cars, benches, bins        | 0.10    | 0.80   | They stand still                              |
| 2     | Pavement, squares                 | 0.20    | 0.75   | Grey path where people walk                   |
| 3     | Side streets                      | 0.30    | 0.65   | Two dark wheel tracks per lane                |
| 4     | Main roads, highway               | 0.50    | 0.30   | Traffic keeps them wet and grey               |
| -     | Moving cars, people, water, walls | never   | 0      | Players disliked white moving cars ([V][cs2]) |

- Not pure white: the dusk must stay. Road lines stay visible at 30% or more, or driving gets unfair (I).
- **Wheel tracks**: fixed dark lanes for traffic. For players a ring list of 1,024 dark quads; the oldest goes first (I). Another browser game uses 4,096 ([V](https://github.com/mastro993/gta-lunigiana/issues/223)). **Footprints** use the same list, 2 pixels per step, only close by.
- **Slush and melting**: `uSnow` goes down while `uWet` goes up. Roads first, then pavement, cars, roofs, and grass last (I).

## 4. Fog

| Way                               | Looks                                               | Cost           | Verdict                                    |
| --------------------------------- | --------------------------------------------------- | -------------- | ------------------------------------------ |
| Flat layer over the screen        | Like a dirty window. Roofs and street equally pale  | One extra pass | No                                         |
| By height                         | Street pale, tall roofs clear. The city gets depth  | S              | **Yes.** Our leaning towers show this well |
| By distance from the player       | You see around you, the edge is gone                | S              | **Yes.** This is "still see a little"      |
| Drifting noise                    | Banks that move. Without it, it looks like a filter | S              | **Yes**, slow: 1 to 2 m/s                  |
| Clear cone in front of headlights | You see further where you drive                     | S              | **Yes**, for your own car                  |

From above, real fog would look much the same everywhere: you look through one thin layer. **So the clear circle is a game rule, not nature** (I).
Each pixel already knows its height: `gl_FragCoord.w` is `1 / (E - h)` in our projection (M). So no extra pass is needed.

```glsl
// In LIGHT, called at the end of ground, road, field, building, solid and sprite. A sketch, not compiled.
uniform vec4 uFog;       // least, most, start and end of the fade in metres
uniform vec4 uFogMore;   // top of the layer in metres, player x, player y, time
uniform vec4 uBeam;      // headlights: direction, how far, on or off
float fogAt(vec2 p) {    // p: the spot on the map
  float h = uEye.z - 1.0 / gl_FragCoord.w, cap = uEye.z * 0.82;
  float z = h > 0.0 ? cap * h / max(cap - h, 0.1) : h;  // undo the squeeze of lift()
  vec2 r = p - uFogMore.yz;
  float d = length(r);
  float beam = uBeam.w * smoothstep(0.80, 0.95, dot(r / max(d, 0.1), uBeam.xy)) * (1.0 - smoothstep(uBeam.z * 0.6, uBeam.z, d));
  float a = mix(uFog.x, uFog.y, smoothstep(uFog.z, uFog.w, d)) * (1.0 - 0.6 * beam);
  a *= 0.85 + 0.3 * smoothNoise(p / 40.0 - uFogMore.w * vec2(0.04, 0.015));
  return clamp(a * (1.0 - smoothstep(0.3, 1.0, z / uFogMore.x)), 0.0, 0.92);
}
```

To do for this (M): pass `uEye` and the spot `p` to every pixel shader. Buildings and solids lack `p` now. Light pools are drawn last, so they must fade in fog too. On hills, `z` counts from the ground in the middle of the screen. More theory: [Inigo Quilez](https://iquilezles.org/articles/fog/) (V). A smooth step is easier to tune.

### Three densities

| Fog (I) | Least | Most | Fades from, to | Half gone at (M) | Top of the layer | On foot, in a view of 119 x 55 m         |
| ------- | ----- | ---- | -------------- | ---------------- | ---------------- | ---------------------------------------- |
| Light   | 8%    | 25%  | 40 to 90 m     | Never            | 15 m             | You see all. Only the mood changes       |
| Medium  | 12%   | 60%  | 22 to 50 m     | 42 m             | 20 m             | Left and right pale, top and bottom fine |
| Dense   | 15%   | 88%  | 12 to 28 m     | 20 m             | 30 m             | A clear circle, shapes behind it         |

**At speed the circle must grow.** At 25 m/s, 20 m is only 0.8 s (M).

- Add 1 metre to both fade distances per m/s. Dense fog at 25 m/s is then half gone at 45 m, or 1.8 s (M).
- Braking from 25 m/s takes 39 m, if a car brakes at 8 m/s² (M). So it stays tight: slow down in dense fog.

**Fair for everybody** (I)

- The same fog for all, each with a circle round their own character. The small map stays clear.
- Never hidden: teammates, name tags, police lights, headlights, your goal, dropped bags. You lose detail, not information.
- Police see 100%, 75% or 50% as far. One who sees you is always drawn clearly: nobody unseen sees you.

**Lamps with halos** (I): light pools 1.6x as wide and 0.7x as strong, plus a small one at the lamp head. Keep the 7 flat steps of the glow shader: that is the pixel style. Colours over the day are in file 34.

## 5. Other weather that fits (I)

| Kind                    | What you see from above                         | Worth it?                                              |
| ----------------------- | ----------------------------------------------- | ------------------------------------------------------ |
| Overcast, cloud shadows | Big soft shapes glide over roofs and streets    | **Yes, first.** Nearly free. Links dry and rain        |
| Low sun after rain      | Wet road with warm, bright pools                | **Yes.** Free: wet road plus the colours of file 34    |
| Clear cold night        | Sharp lights, small puffs of breath and exhaust | **Yes, small**                                         |
| Wind, leaves, litter    | Papers roll along the kerb, trees shake         | **Later.** At most 40. Can make people sick ([V][sdv]) |
| Sea mist                | Fog on the water and the first streets          | **Later.** The shader needs the distance to the coast  |
| Light haze              | The far edge a bit pale                         | It is light fog in a warm colour                       |
| Heat shimmer, rainbow   | We look down, not across and not at the sky     | **No.** Shimmer also needs an extra pass               |

## 6. Where it applies

| Tool, cheapest first     | What it does                                                                 | Cost                            |
| ------------------------ | ---------------------------------------------------------------------------- | ------------------------------- |
| **1. Floor of the view** | `floor < 0` is the metro: skip all weather. The code has this number already | Saves time                      |
| **2. Depth test**        | A roof that is drawn hides the drops below it                                | Free                            |
| **3. Room rectangle**    | One turned rectangle for the place you are in, when its roof is cut away     | One test per drop and per pixel |
| **4. Roof map**          | 256 x 256 cells of 1 m from above: how high bridges, shelters and roofs are  | 64 KB, drawn again every 32 m   |

- **Start with 1, 2 and 3.** Add 4 for dry strips under bridges. Remember Me does this with 256 x 256 for 20 x 20 m ([V][l2a]).
- No stencil: the canvas asks for none, and file 32 does not need it either.
- **One rectangle is enough** (M): with the camera above the room, a drop outside it is seen even further out. Only drops with their own spot inside must go. An L-shaped room needs two.

### Rules per place (I, from the owner's wishes)

| Place                                 | Falling rain or snow | Floor                        | Fog                      | Sound of the weather         | Tool           |
| ------------------------------------- | -------------------- | ---------------------------- | ------------------------ | ---------------------------- | -------------- |
| Street, park, on a roof               | Yes                  | Wet or white                 | Yes                      | Full                         | -              |
| Bus shelter, awning, roof edge        | Hidden by the roof   | Dry strip, drips at the edge | Yes                      | 75%, ticking on the roof     | 2, 4           |
| Under a bridge, elevated railway      | Hidden by the deck   | Dry strip, drips at the edge | Yes                      | 70%, with echo               | 2, 4           |
| Road tunnel                           | No                   | Dry after 10 m               | Fades out in 15 m        | Fades out in 20 m            | 3              |
| Tram or bus, roof drawn               | Yes, on its roof     | Its roof is wet or white     | Yes, as on foot          | Muffled, ticking on the roof | 2              |
| Tram or bus, roof cut away            | Not in the vehicle   | Dry inside                   | None inside, yes outside | Muffled, ticking on the roof | 3, moves along |
| Car you drive                         | Yes, on its roof     | -                            | Yes                      | Muffled, wipers, wet tyres   | 2              |
| Elevated station with a roof          | None on the platform | Dry, wet at the open ends    | Half                     | 75%, loud ticking            | 2, 3           |
| Shop with windows, hall over a street | No                   | Dry, wet steps at the door   | No                       | Muffled                      | 3              |
| Room without windows                  | No                   | Dry                          | No                       | Very soft                    | 3              |
| Stairs to the metro                   | Fades going down     | Wet steps at the top         | Fades out                | Fades out in 10 m            | 1              |
| Metro: halls, platforms, trains       | No                   | Dry                          | No                       | **None**                     | 1              |

Two traps in our code (M):

- When you look at a lower floor, `isSeen` in `map/floors.ts` leaves out the station roofs. **Then nothing hides the drops.** A covered platform needs its rectangle at that moment.
- In the metro, the street is still drawn at 9% brightness. Switch drops, rings and fog off there completely.

| Mixed picture                            | What to draw (I)                                                                              |
| ---------------------------------------- | --------------------------------------------------------------------------------------------- |
| You in a shop, the street in view        | Room dry and clear. The street, dimmed to 45% (file 32), keeps its rain and fog. That is cosy |
| A friend in a shop or metro, you outside | A closed building with rain on its roof. Each phone draws its own floor                       |
| Walking through a door                   | Weather in the room fades in the same 250 ms as the roof. Sound in 400 ms                     |

**Sound** (I): four loops: soft rain, hard rain, ticking on a roof, wind. Muffled = 9 dB softer with a low-pass filter at 700 Hz: a small game engine does exactly that ([V](https://github.com/rornic/ochre/pull/206)). Snow makes the city quieter: traffic at 70%. Fog has no sound of its own, but a fog horn at the harbour fits.

## 7. How weather changes

- `weatherAt(seed, day, second)` gives the same answer on every phone. No messages needed.
- It changes grip and police, so it belongs to the **game rules**: pure, no `Math.random()`, no `Date.now()`.
- Only wet and white ground have a memory. Work them out again from the start of the day in steps of 1 s: at most 900 small sums for a day of 15 minutes (M). Late joiners get the same road.
- Single drops and flakes are only pictures. They may differ per phone.
- **Blend numbers, not pictures.** Each kind is a row of numbers: rain, snow, fog, cloud, wind.
- **Dry to rain** takes 45 to 60 s: clouds, wind, first drops, dark spots, wet, puddles. Rain to dry takes 40 s (I).
- **The road dries** in 2 to 3 min, lanes first. Puddles need 4 to 5 min (I).
- **Fog** comes and goes in 60 to 90 s. **Snow** grows in 2 to 3 min and melts in 3 to 4 min (I).
- In Remember Me's example, ground dries 5 times slower than it gets wet, and puddles 14 times slower ([V][l2b], sums M).

**How often.** It rains 7.4% of the time in the Netherlands ([V](https://www.buienradar.nl/nederland/weerbericht/blog/het-regent-nog-geen-8-van-de-tijd-88e75f)). In a game you would hardly notice that. But too much annoys. So (I):

- **One weather story per day.** For example: grey morning, rain from minute 4 to 8, wet and golden end.
- Heavy weather lasts 2 to 5 minutes, dense fog at most 3. Never the same heavy weather two days in a row.
- Day 1 is dry. No new dense fog in the last 2 minutes ("last call").
- Show an icon for the day in the morning, so players can plan.

| Climate, one per city (I)  | Dry or grey | Drizzle, rain | Thunder | Fog | Snow |
| -------------------------- | ----------- | ------------- | ------- | --- | ---- |
| Mild, by the sea (default) | 50%         | 28%           | 6%      | 14% | 2%   |
| Cold                       | 45%         | 12%           | 1%      | 12% | 30%  |
| Warm, by the sea           | 62%         | 18%           | 15%     | 5%  | 0%   |
| Dry and hot                | 88%         | 5%            | 4%      | 3%  | 0%   |
| Wet and tropical           | 38%         | 35%           | 22%     | 5%  | 0%   |

## 8. Effect on play

Real tyres: dry 0.80 to 0.90, wet 0.50 to 0.70, packed snow 0.20, ice 0.10 ([V](https://hpwizard.com/tire-friction-coefficient.html), from a textbook). That is far too slippery for thumbs. My numbers, as a share of dry asphalt (I):

| Surface         | Dry  | Damp | Rain | Heavy rain | Snow | Slush |
| --------------- | ---- | ---- | ---- | ---------- | ---- | ----- |
| Asphalt         | 100% | 95%  | 85%  | 80%        | 65%  | 75%   |
| Pavement, stone | 95%  | 90%  | 80%  | 75%        | 60%  | 70%   |
| Tram rails      | 90%  | 80%  | 70%  | 65%        | 60%  | 65%   |
| Grass, dirt     | 70%  | 65%  | 55%  | 50%        | 50%  | 50%   |

- Braking from 15 m/s on asphalt: 14 m dry, 17 m in rain, 18 m in heavy rain, 22 m on snow (M, if dry brakes give 8 m/s²).
- Grip follows the **ground**, not the sky. A road stays slippery after the shower.
- Traffic drives 10% slower in rain and 25% slower on snow (I).

| Thing (I)          | Drizzle | Rain  | Heavy rain | Snow  | Medium fog | Dense fog |
| ------------------ | ------- | ----- | ---------- | ----- | ---------- | --------- |
| How far police see | 100%    | 95%   | 85%        | 90%   | 75%        | 50%       |
| People outside     | 90%     | 60%   | 35%        | 70%   | 90%        | 70%       |
| With an umbrella   | 30%     | 60%   | 50%        | 10%   | 0%         | 0%        |
| Headlights on      | Half    | All   | All        | All   | All        | All       |
| Taxis              | x 1     | x 1.5 | x 2        | x 1.3 | x 1        | x 1       |

- Studies of real streets give 13% to 56% fewer people in rain ([S](https://escholarship.org/content/qt3zn9f4cr/qt3zn9f4cr.pdf)). San Andreas removes up to 80% (V, in file 30).
- People do not vanish. New ones come less often, the others hurry to a door, a shelter or the metro.
- An umbrella from above is a bright round shape: **our best sign of rain**. File 30 has that person already.
- Leave out: wet clothes, cold, cars that get stuck, lightning that hits things.

## 9. Cost on a phone

Nothing is measured. A sum for a made-up chip: 4 cores, 800 MHz, 80% used, one sum per tick (rule from Arm, S). One full-screen layer of 40 sums per pixel then costs (M, a rough guide):

- 1.3 ms with our chunky pixels (82,290), and 5.1 ms with one pixel per screen point (329,160).
- **So chunky pixels are our luck.** From a view of 450 m the canvas gets sharper: stop drops, rings and noise there.
- Hidden pixels under see-through things are still worked out ([S](https://support.arm.com/documentation/101897/0304/Fragment-shading/Blending)). Thin drops yes, big see-through squares no.
- MDN advises a smaller canvas, and work per corner instead of per pixel ([V](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)). We do the first already.

**In the shaders we have**: wet, puddles and rings in the ground; snow on ground, roads, roofs and solids; fog in all of them; brighter pools in the glow. **New**: one program and one draw call for rain and snow. Build each shader with and without weather, both at the start. Then a dry day costs nothing, and the first drop gives no hiccup (I).

| Setting (I)              | Low          | Mid       | High      | Reduced motion   |
| ------------------------ | ------------ | --------- | --------- | ---------------- |
| Copies, rain / snow      | 200 / 150    | 600 / 350 | 900 / 500 | At most 100 / 60 |
| Rings                    | Off          | On        | On        | Stand still      |
| Wet, snow cover, fog     | On           | On        | On        | On               |
| Fog banks                | Off          | On        | On        | On, not moving   |
| Puddles, stretched light | Puddles only | Both      | Both      | Both             |
| Spray, drips, leaves     | Off          | 30 puffs  | 60 puffs  | Off              |
| Player's snow tracks     | 128          | 512       | 1,024     | As set           |

Start with Mid. Go one step down when frames take over 20 ms for 3 s. The rules of play are the same in every setting.

**Eyes and flashes**

- Web rule: no more than 3 flashes in one second. A flash is a change of 10% or more in brightness ([V](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)).
- On a dark street, the 34% flash of the proof of concept changes 10.3%. With 25% white it is 6.5% (M). **So 25% at most**, one rise and one slow fall.
- `prefers-reduced-motion` tells what the owner of the phone wants ([V](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)). Use it as the starting value.

## 10. With a tilted camera

| Part            | Straight down (now)           | Tilted (M for the angles, I for the rest)                                                                                                            |
| --------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rain            | To the middle                 | The spot moves down. At 20 degrees just over half way to the bottom edge, **at 33 degrees on that edge**. Beyond that, all rain runs down the screen |
| Fog             | Clear circle, roofs stick out | More fog at the top of the screen: you look through more of it                                                                                       |
| Snow            | On top faces                  | The same, and ledges become visible                                                                                                                  |
| Reflections     | Stretched to the middle       | Stretched down the screen, and longer                                                                                                                |
| Roofs hide rain | Always                        | No longer: you look under shelters. **The roof map becomes needed**                                                                                  |
| Room rectangle  | Works                         | Drops in front of the room fall over it. Test their height as well                                                                                   |

That is why rain down the screen looks fine in games with a slanted view (I). Write drops as real points in space, as in section 2. Then a tilt only changes the projection.

## 11. Next steps and open points

**Order**: `weatherAt` with tests, wet road and cloud shadows, streaks and rings, fog, places, **measure on a phone**, then snow and storms. Show rain to the owner as a short video: still, wind, driving, zooming.

**For the owner to decide, with my advice**

- May weather change grip and police sight? Yes, as small as in section 8.
- Snow in every city? Mostly in cold ones. Then it stays special.
- May each player set weather to 0%? Yes. A small advantage, but this is co-op.
- Cut the roof off a tram you ride in? No. Less work, and you see the rain on it.

**Not certain**

- I found no released top-down game that is proven to use rain to one spot. The geometry is right (M). The look must be tested.
- All densities, times, shares and grip numbers are starting values. All costs are estimates.

[l2a]: https://seblagarde.wordpress.com/2012/12/27/water-drop-2a-dynamic-rain-and-its-effects/
[l2b]: https://seblagarde.wordpress.com/2013/01/03/water-drop-2b-dynamic-rain-and-its-effects/
[ffo]: https://forums.factorio.com/viewtopic.php?t=113702&start=40
[sdv]: https://steamcommunity.com/app/413150/discussions/0/133258593406664063
[cs2]: https://steamcommunity.com/app/949230/discussions/0/3877096256101151249
[gtw]: https://www.grandtheftwiki.com/Weather
