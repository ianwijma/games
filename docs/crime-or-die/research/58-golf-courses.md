# Golf courses

Study for the game, 2026-12-30: can the map generator lay out a massive golf course in an ultra rich area? The same kind
of research as [49](49-inside-a-full-police-station.md). No code.

## Summary

1. **First choice: 9 holes, par 36, on 460 x 330 m (15 ha).** A road and clubhouse at the bottom, the sea at one side. Plan in [part 9](#9-the-proposal-one-course-of-9-holes) (M).
2. **Smallest that still looks right: 10 ha** (380 x 270 m) for a real par 36. **6.5 ha** (300 x 215 m) for 9 short holes, par 31 (M).
3. **18 holes need 19 ha at least**, better 24 (M). A big block of our rich side is 400 to 600 m wide, so 9 holes fit in one.
4. **Half the real length, but not half the width.** Cars, people and trees do not shrink. Keep 45 m between two holes.
5. **Recipe: one drawn plan, stretched to the land, then pushed right.** It worked on 7 of 7 shapes, two with corners cut off (M).
6. **Holes run clockwise along the edge, then a loop inside.** The first tee and the last green lie at the clubhouse.
7. **From the air you know it by:** groups of pale sand, bent light ribbons, a very light round green at each end, stripes.
8. **Make it a thing of its own:** a park kind `golf` that only the ultra rich area may pick, from 6.5 ha up.
9. **We have already:** a golfer with a bag, a clubhouse, a helipad. **We miss:** a golf cart, four sorts of grass, a flag.

**Marks.** V = read in the source. R = a page reader read the page for me and answered my questions. S = only seen in a
search summary, check it first. M = measured or calculated by me, or read in our code. I = my own idea or estimate. The
number after V, R or S is the source in the [list](#sources). Every size under "Ours" is I, unless marked. V25 is a
generator that its maker compared with 200 real courses: good numbers, but not an architect's rule.

## 1. Kinds of course, and the land they need

### Kinds

| Kind      | Where                          | From above                                                              | Hazards                     | Mark   |
| --------- | ------------------------------ | ----------------------------------------------------------------------- | --------------------------- | ------ |
| Links     | Sandy coast, no trees          | Pale, yellow-brown, wavy. Fairways run into each other. Tiny round pits | Wind, pot bunkers, gorse    | S28    |
| Parkland  | Inland, good soil              | Dark green, ribbons between rows of trees, ponds                        | Trees, water, sand          | S28    |
| Heathland | Inland, sandy                  | Green ribbons in brown and purple heather, some pines                   | Heather, gorse              | S28, I |
| Desert    | Dry land                       | Bright green islands on sand and rock. The hardest contrast of all      | Everything beside the grass | S28    |
| Resort    | Hotel or villas, often a coast | Neat, bright, palms, white sand, blue water, houses along it            | Water, sand                 | I      |

- **For us: resort**, with palms, white sand and one side on the sea. It fits "ultra rich" and "island".
- In a hot dry place the grass is limited, not the land: 36 ha of watered grass around Phoenix, on sites of 80 to 320 ha (S29).

### Land

| Course                  | Length         | Land          | Mark                                               |
| ----------------------- | -------------- | ------------- | -------------------------------------------------- |
| 18 holes, new           | 5,000 m and up | 71 to 101 ha  | V1, with range and clubhouse. R&A: 60 or more (V4) |
| 18 holes, middle one    | -              | 61 ha         | V3, survey of American courses, 2015               |
| 9 holes, full           | 2,750 m and up | 30 ha or more | V4                                                 |
| 9 holes, middle one     | 2,840 m        | 24 ha         | V3                                                 |
| 18 holes, executive     | 2,200 to 4,800 | 20 to 50 ha   | V4, called "intermediate" there                    |
| 9 holes, executive      | 1,100 to 2,400 | 10 to 25 ha   | V4                                                 |
| 9 holes, all par 3      | Under 1,500 m  | 8 to 15 ha    | V4                                                 |
| 9 holes, pitch and putt | Under 600 m    | 2 to 5 ha     | V4                                                 |
| One par 4 of 380 m      | 380 m          | 4.25 ha       | V4, with 110 m of width for safety                 |

**Three real examples that help us most**

| Land    | What is on it                                                                 | Mark |
| ------- | ----------------------------------------------------------------------------- | ---- |
| 12.1 ha | 9 holes, par 30, 1,503 m, **and** a range of 275 m, a putting green, minigolf | V4   |
| 12.1 ha | 9 holes, par 32, 2,302 m. Car park and clubhouse not counted                  | V4   |
| 6 ha    | 9 par 3 holes, 813 m, and a range of 250 m                                    | V4   |

So a real course that is as long as ours will be (1,500 m) lies on 12 ha. Our 10 to 15 ha is not strange.

### With houses around it

| Layout                              | Land, 18 holes | Side for houses | Between the houses | Mark         |
| ----------------------------------- | -------------- | --------------- | ------------------ | ------------ |
| Core: all holes side by side        | 51 to 57 ha    | 3 km            | -                  | V2, side S30 |
| Two holes side by side, then houses | 61 ha          | 7.5 km          | 152 m or more      | V2, side S30 |
| One hole, houses on both sides      | 51 to 71 ha    | 14 km           | 91 m or more       | V2, side S30 |

- **Core is best for golf and takes the least land** (V2). Houses only stand along the outside.
- **For us: core, with villas along two edges.** Houses between the holes need much more land and more roads.

### What the land is used for

Middle of all American courses with 18 holes, and with 9 (V3). In hectares.

| Part      | 18   | 9   | Part            | 18  | 9   |
| --------- | ---- | --- | --------------- | --- | --- |
| Rough     | 19.4 | 6.3 | Range, practice | 2.4 | 1.3 |
| Fairway   | 11.4 | 5.3 | Bunkers         | 1.0 | -   |
| Wild land | 10.4 | -   | Car park        | 1.0 | -   |
| Water     | 2.6  | -   | Buildings       | 0.9 | -   |
| Greens    | 1.3  | 0.6 | Cart paths      | 0.7 | -   |
| Tees      | 1.2  | 0.5 | Clubhouse lawns | 0.7 | 0.5 |

**The greens are only 2% of the land, the sand not even that.** They still make the picture.

## 2. One hole in every detail

### Length and bend

| Par | Real, for men (V4) | Real, women (V4) | Ours         | Shots to the green | Bends                         |
| --- | ------------------ | ---------------- | ------------ | ------------------ | ----------------------------- |
| 3   | Up to 240 m        | Up to 200 m      | 60 to 100 m  | 1                  | None                          |
| 4   | 220 to 450 m       | 180 to 380 m     | 130 to 215 m | 2                  | None or one                   |
| 5   | 410 to 650 m       | 340 to 550 m     | 215 to 300 m | 3                  | None, one, or two (also an S) |

- **A bend ("dogleg") lies where the first shot lands:** 240 to 244 m from the back tee (R6, R15). It turns 45° at most (R6).
- Ours: the bend at 50 to 72% of a par 4. In a par 5 at 34 to 50% and again at 66 to 80%. At most 50°.

### Sizes, from tee to flag

| Part             | Real                                                                             | Ours                                       | Mark         |
| ---------------- | -------------------------------------------------------------------------------- | ------------------------------------------ | ------------ |
| Tees             | 3 to 5 flat boxes behind each other. Together over 300 m², on a par 3 over 400   | 2 or 3 boxes, 10 x 7 and 7 x 6, 12 m apart | V5, V16      |
| One tee          | 74 m² at least                                                                   | 42 m²                                      | S31          |
| Tee to fairway   | 45 to 90 m of rough                                                              | 25 m                                       | V25          |
| Fairway          | 25 to 55 m wide, 41 on average. 50 to 60 where the ball lands. In big matches 23 | 20 m, 26 at the landing, 16 at the green   | V16, V5, S32 |
| Semi-rough       | 2.5 to 4 m: one or two mower widths. Grass 2.5 to 5 cm                           | 2 m                                        | V16          |
| Rough            | The rest of the hole. 5 to 7 cm                                                  | Up to 20 m from the middle line            | S32          |
| Collar, fringe   | 0.6 to 0.9 m round the green                                                     | 1.5 m, or you do not see it                | S32          |
| Green            | 500 m² at least, 600 on average: 28 m across. A blob, never a circle             | 250 m²: 15 to 22 m long                    | V5, V13      |
| Flag             | Stick of 2.1 m, hole of 10.8 cm                                                  | Stick 2.5 m, cloth 1 x 0.7, hole 30 cm     | S33          |
| Fairway bunker   | 65 to 75 m². Flat                                                                | 8 x 5 m                                    | R15, V14     |
| Greenside bunker | 25 to 40 m². American ones 19 to 230. Deeper: 0.9 to 1.5 m                       | 6 x 4 m, with a dark edge at the flag side | R15, S34     |
| Bunker to green  | 3 to 3.7 m                                                                       | 2 m                                        | V13, V14     |
| Cart path        | 2.4 m wide or more, at tees and greens 3 to 3.7 m                                | 2.5 m, 3.5 m at tees and greens            | S35, V7      |
| Path to green    | 12 to 18 m from its edge. From a tee 8 to 12. From the fairway 12 to 18          | 15 m from the middle line                  | V7           |
| Path, bends      | Radius 37 m or more                                                              | 12 m                                       | V7           |
| Trees            | Not within 30 m of the green, on the side of the sun                             | First tree 20 m from the middle line       | V5           |
| Distance markers | Red 100, white 150, blue 200 to the green. Discs in the grass, or poles          | The same colours at 50, 75 and 100 m       | S33          |
| Stakes           | White: outside. Red and yellow: water. Blue: under repair                        | White along the edge, red at the water     | S36          |

### Where the hazards go

| Hazard          | Real rule                                                                    | Mark    | Ours                                          |
| --------------- | ---------------------------------------------------------------------------- | ------- | --------------------------------------------- |
| Fairway bunkers | Beside the landing spot. Often a string along the **outside** of a bend      | V25     | 2 at each bend, outside, 14 m from the middle |
| Green bunkers   | Front left and front right. Those behind the green are taken away these days | R15     | 2 per green, one a bit further forward        |
| How many        | 9 holes have about 20 to 30                                                  | V25     | 32 in the plan. It may be fewer               |
| Water along     | Beside the hole is best                                                      | R6      | Its edge 10 to 20 m from the middle line      |
| Water across    | Just after the tee, just before the green, or at 275 to 320 m                | R6      | One par 3 over a cove. Nothing else           |
| A safe way      | Always a longer, safe way round. Not everybody can hit over it               | V5, V14 | A path round every pond                       |
| Green, open     | About three quarters of the edge is open, a quarter well guarded             | V13     | Front always open, one fairway wide           |

### Three holes as pictures

Sketches, not to scale. `T` tee, `:` fairway, `o` sand, `G` green, `^` tree, `~` water, `+` cart path.

```text
Par 3, 80 m            Par 4, 170 m, bend right        Par 5, 250 m, an S
 ^  ^  ^  ^             ^  ^  ^  ^  ^  ^  ^  ^          ^  ^   o ^  ^  ^
   oGGo   +               o::::::::::  oGG  ^            ^    GGG  +  ^
 ^ GGG    +             ^ :::::::::::::GGG               ^   oGG::  +
    .    + ^             :::::::       o  ^                 :::::  +  ^
 ^ ~~~~  +              ::::::  + + + + +               ^  :::::  + ~~~
   ~~~~~ + ^            ::::   +  ^   ^  ^                ::::: o + ~~~~
 ^       +              ::::  +  ^   ^                    :::::   +  ~~
   TTT   +              ::::  +    ^   ^                ^ o ::::: + ^
 ^  ^  ^  ^              .   +   ^   ^                     ^ :::: +
                        TTT  +     ^                          TTT +
```

A par 3 has **no fairway**, only a mown patch before the green (V25). That makes it easy to tell from the air.

## 3. How the holes fit together

### Three ways to lay them

| Way             | How                                                                           | Good                                                  | Bad                                 | Mark    |
| --------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------- | ------- |
| Returning nines | Holes 1, 9, 10 and 18 all touch the clubhouse                                 | Start in two places, stop after 9                     | Needs room round the clubhouse      | V2, V5  |
| Out and back    | 9 holes away along the coast, 9 back beside them                              | Fits a narrow strip                                   | Hole 9 is far away. Half has no sea | V2, V12 |
| Figure eight    | Clubhouse inland in the middle. Right loop clockwise, left loop the other way | Both nines reach the sea, one with it left, one right | Needs a wide coast                  | V12     |

### The rules

| Topic           | Rule                                                                                                                           | Mark    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------- |
| Direction       | **Clockwise.** Most people miss to the right. Then the ball lands inside, not at the neighbours                                | S37     |
| Pars, 18        | 4 par 3, 10 par 4, 4 par 5: par 72. 9 holes: 2, 5 and 2: par 36                                                                | V5      |
| Order           | Not a par 3 first or last. Not on hole 2 either: it makes a queue. Spread them out                                             | V5, V11 |
| Ending          | In the last four holes one short and one long                                                                                  | V5      |
| Compass         | The holes play in all directions, and all par 3s in different ones. No long rows side by side                                  | V5, V11 |
| Sun             | Hole 1 not into the morning sun, the last not into the evening sun. So the clubhouse best lies in the north, never in the west | V5, R6  |
| Green to tee    | 67 m in the middle, 126 m at the long end, over 200 real courses                                                               | V25     |
| Hills           | High tee, seen green. Along valleys, not over tops. Uphill 3% at most, sideways 7%, rolling under 10%                          | R6      |
| Bend on a slope | The high side on the outside of the bend                                                                                       | R6      |
| Coast           | A few holes along it, not all. One across a cove is the photo everybody takes                                                  | V12, I  |

Our sun: from straight above nobody plays into it. **Leave that rule out.** The clubhouse goes where the road is.

### Safe distances

There is **no official number** (R8, R10). These are habits.

| From the middle line to            | Real                                                   | Ours                    | Mark       |
| ---------------------------------- | ------------------------------------------------------ | ----------------------- | ---------- |
| The edge of the land               | 46 m on the left, 53 on the right. New courses 60      | 25 m. At tee, green 18  | R8, R6, R9 |
| A hole beside it, middle to middle | 76 to 91 m. At the very least 61                       | **45 m**                | R6, V2     |
| Tee or green of another hole       | 53 to 61 m                                             | 30 to 37 m              | R6         |
| A house                            | The edge, and 11 m more                                | 35 m                    | R9         |
| A big road                         | 110 m. A small road or footpath: 50 m from the fairway | 25 m and a hedge or net | R9         |
| Total width, one hole              | 91 to 107 m. New ones 110 to 140                       | 50 m                    | R8, R9, V4 |

- The angle of misses is about 15° to each side of the tee (R9, S38). So a hole may be **narrow at the tee** and must be wide where the ball lands.
- **Why 45 m:** 20 m fairway, 7 m rough on both sides, 11 m for a row of trees and the path (I). With 40 m it still fits, without room for trees.

## 4. Everything else

### Buildings and places

| What                 | Real size                                                                                 | Where                                        | Ours                                | Mark     |
| -------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------- | ----------------------------------- | -------- |
| Whole clubhouse site | 1.2 to 2 ha                                                                               | On the road. Sees tee 1 and green 9          | 110 x 62 m                          | V17      |
| Clubhouse, plain     | 610, 740 and 1,020 m²                                                                     | Beside tee 1                                 | -                                   | V17      |
| Clubhouse, very rich | 4,650 to 4,830 m². The largest 13,000                                                     | As above, on a rise                          | 60 x 26 m, two floors               | S39      |
| Car park             | 120 to 130 places with 9 holes, 150 to 200 with 18. A simple course of 9: 20 to 40        | Street side                                  | 60 to 80 places, half full          | V17, V4  |
| Valet                | No size found                                                                             | A roof over the drive, before the front door | A loop of 20 m, 4 dear cars         | I        |
| Cart barn            | 6.6 m² a cart, so 480 m² for 72. Out of sight, near the shop                              | Beside the clubhouse                         | 20 x 12 m, 12 carts in rows outside | V17      |
| Driving range        | 300 x 100 m. Smallest useful one 250 x 70. One place is 3 x 4 m                           | Beside the clubhouse                         | 140 x 48 m, 12 places               | V4, V5   |
| Range, net           | 37 to 43 m high                                                                           | Along road and holes                         | Poles of 12 m                       | V18      |
| Practice green       | 740 to 1,400 m²                                                                           | Between clubhouse and tee 1                  | 18 m across, 6 small flags          | V20, V5  |
| Practice bunker      | 23 x 9 m                                                                                  | Beside it                                    | 12 x 6 m                            | V20      |
| Halfway house        | Only needed when hole 9 ends far from the clubhouse                                       | Where paths cross                            | 8 x 6 m, with a view                | S40      |
| Toilets              | One per 9 holes, as far from the clubhouse as you get                                     | Where four holes meet                        | 5 x 4 m                             | S40      |
| Shelter              | A hut of 3 x 3 m with a wide roof, against lightning                                      | High and far                                 | 4 x 4 m                             | S40      |
| Greenkeepers' yard   | 930 to 1,200 m² of building. For 9 holes 370 to 465. Chemicals in a building of their own | At the edge, hidden, own gate                | 35 x 38 m with a shed of 20 x 12    | V19, S41 |
| Irrigation pond      | 1.4 and 4 ha at two real ones. 3.7 m deep                                                 | Low, in the middle, seen from many holes     | 52 x 26 m, a small pump house       | S42      |
| Bridges              | No size found                                                                             | Where the path meets water                   | Wood, 3 m wide. A car fits. Barely  | I        |
| Helipad              | Pad 10 m, free round it 31 m in all, for a small helicopter                               | Beside the car park, away from the range     | 10 m circle, 30 m free              | S43      |
| Gate                 | No size found                                                                             | On the road                                  | Two pillars, a hut 3 x 3, a bar     | I        |

### Rooms in the clubhouse

| Room               | Real, plain club, m² (V18)              | Rich club                  | Ours, 60 x 26 m, m²   | From above                        |
| ------------------ | --------------------------------------- | -------------------------- | --------------------- | --------------------------------- |
| Hall               | Part of the 30% for walls and corridors | High, with a stair         | 100                   | Marble, a round carpet            |
| Pro shop           | 106, of which 72 to sell in             | 74 to 280 (S39)            | 120                   | Racks of clubs, pink shirts       |
| Bar and restaurant | 85, for 62 people                       | Two grills with bars (S39) | 250                   | Long bar, round tables            |
| Big room           | 149, for 160 people                     | -                          | 200                   | Round tables, a stage             |
| Kitchen            | 143                                     | -                          | 120                   | Steel                             |
| Lockers, showers   | 56, with 160 half lockers               | 334, with 662 (S39)        | 2 x 120               | Rows of wood, a bench, a carpet   |
| Bags and shoes     | 9                                       | A room of its own          | 60                    | Bags on racks                     |
| Offices            | 70                                      | -                          | 60, and the president | Desk, golf hole in the carpet     |
| Trophies           | -                                       | -                          | 40                    | Glass cases, gold                 |
| Terrace            | 1.1 to 1.4 a seat (V17)                 | -                          | 110 x 10 m            | Parasols, looks at the last green |

**One wing for golf, one for eating, the hall between them** (I). The way of a golfer is: drop the bag, park, pay, take a
cart, tee 1 (V17). Put those five in that order along the front.

## 5. How it looks from above

### What you know it by, the strongest first (I)

| #   | Sign                                                         | Why it works                                                             |
| --- | ------------------------------------------------------------ | ------------------------------------------------------------------------ |
| 1   | **Pale sand in groups of 2 to 4**, soft round shapes         | Nothing else in a city has it. Computers find courses this way too (S44) |
| 2   | **A light ribbon that bends**, in darker grass               | A park has paths, a field has corners. This has neither                  |
| 3   | **A small, very light, smooth blob at the end**, with a flag | It is the lightest green there is                                        |
| 4   | **Stripes** on the ribbon                                    | Says: somebody mows this every day                                       |
| 5   | **Ribbons side by side with trees between them**             | Shows that it is many holes, not one lawn                                |
| 6   | **Smooth ponds** close to the ribbons                        | In a park a pond has a path. Here it has grass up to the edge            |
| 7   | **A thin pale path with white carts**                        | Gives the size                                                           |
| 8   | **One big building with a round drive and a terrace**        | Closes the picture                                                       |

If you can only do three: 1, 2 and 3. **A field with holes but without sand looks like a park.**

### Colours

All colours are my proposal (I). I did not compare them with our own palette.

| Part           | Resort, by the sea (advice) | Links, dry   | Heath                  | Desert           | Winter in a warm place |
| -------------- | --------------------------- | ------------ | ---------------------- | ---------------- | ---------------------- |
| Green          | `#8fd468`                   | `#b5c26a`    | `#8cc065`              | `#86d15e`        | `#7fce5b`              |
| Fairway, light | `#6cbb4c`                   | `#a9ad5b`    | `#79a950`              | `#5fb845`        | `#5dbb48`              |
| Fairway, dark  | `#58a53f`                   | `#989c4e`    | `#689845`              | `#4ea338`        | `#4ca53b`              |
| Semi-rough     | `#4a9238`                   | `#a59a52`    | `#5c8640`              | `#4a9238`        | `#a8995a`              |
| Rough          | `#3c7f31`                   | `#b8a45e`    | `#7a6a4a`              | `#c9a873`        | `#b59d63`              |
| Beside it      | Palms, flowers, hedges      | Dunes, gorse | Purple `#8a5a86`, pine | Red sand, cactus | Bare trees             |
| Sand           | `#f3e9cf`                   | `#e2d1a2`    | `#e8d6a8`              | `#f6eddb`        | `#f0e4c8`              |
| Water          | `#2f8fb0`                   | Sea          | `#3f6f7f`              | `#3aa0b8`        | `#3b7d94`              |

- **Rule: the shorter the grass, the lighter.** Green, tee, fairway, semi-rough, rough. Five steps you can tell apart.
- **By the sea grows paspalum**, a grass that stands salt, with a deep green (S45). In winter warm-land grass turns
  straw-brown, but tees, fairways and greens are sown again and stay "emerald green" in a "golden-brown or tan" rough (V22). A lovely picture.
- The names of kinds and what grows there: S28. That heather is purple in August: I, no source found.

### Mowing patterns

The stripes are not two colours of grass. Mowers bend the blades, and the light does the rest (R21).

| Pattern         | From above                                     | Where                   | Ours                                        | Mark     |
| --------------- | ---------------------------------------------- | ----------------------- | ------------------------------------------- | -------- |
| Half and half   | One half light, the other dark, along the hole | Old clubs. The cheapest | **Links and heath**                         | R21, V16 |
| Stripes along   | Light and dark bands from tee to green         | Many                    | **Resort**, bands of 5 m, so 4 on a fairway | R21, I   |
| Diamonds        | Two sets of slanted stripes                    | Modern                  | Only on hole 9, before the terrace          | R21      |
| Tuxedo          | Light middle, dark edges                       | "Championship"          | -                                           | R21      |
| Along the curve | Bands that follow the bends                    | Wavy land               | Comes by itself when bands follow the line  | R21      |
| Green           | Narrow stripes, straight, with a ring round it | All                     | Bands of 1 m, a new direction every day     | I        |
| Tee             | Straight                                       | All                     | One dark, one light half                    | I        |

I found no width of a stripe in any source. 5 m is chosen because you still see it from high up.

## 6. People and machines

### How many at once

| What                | Real                                                                        | Ours, most          | Mark     |
| ------------------- | --------------------------------------------------------------------------- | ------------------- | -------- |
| A group             | 4, two in a cart                                                            | 2 to 4              | V17, I   |
| Between two groups  | 8 to 10 minutes. The R&A wants 11 to 12                                     | One hole            | S46      |
| 9 holes take        | 2 hours. 18 take 4 or more                                                  | 6 to 8 minutes      | V4       |
| On 9 holes at once  | 12 groups, 48 people, 24 carts. My sum: 2 hours, one group every 10 minutes | 5 groups, 16 people | M        |
| On a match day      | 72 people on 9 holes                                                        | -                   | V17      |
| Carts, 18 holes     | 72 for players                                                              | 20                  | V18      |
| Morning crew        | 19 workers and 3 bosses for 27 holes. 7 people at a town course             | 5                   | V24, R23 |
| On the whole ground | -                                                                           | About 40            | I        |

### By the hour

Real times for the crew: R23 and V24. The rest is I. A day here takes 24 minutes, so one hour is one minute.

| Hour  | Course                                                                  | Clubhouse                                | Groups |
| ----- | ----------------------------------------------------------------------- | ---------------------------------------- | ------ |
| 05:00 | Fog. Sprinklers turn, nobody there. A deer on hole 4                    | Dark. One lamp in the yard               | 0      |
| 06:00 | Crew in carts with headlamps. Bunkers raked, greens mown, new holes cut | Baker's van                              | 0      |
| 08:00 | First group. The mowers work one or two holes ahead of them             | Valet, coffee, carts in a row            | 1      |
| 10:00 | A group on every second hole. Marshal goes round and looks at a watch   | Lessons on the range                     | 5      |
| 12:00 | The drinks cart is the most loved person here                           | Terrace full                             | 4      |
| 15:00 | Crew goes home. Rough mower goes last                                   | Card table, cigars                       | 5      |
| 18:00 | Last groups, long shadows                                               | Dear cars arrive for dinner              | 3      |
| 21:00 | Somebody looks for a ball with a phone                                  | A wedding, or a deal                     | 0      |
| 00:00 | Guard in a cart. Two lovers in a bunker                                 | One light upstairs: the president counts | 0      |

### Who they are

| Who         | Looks from above              | Does                                                          | Have it? (M)        |
| ----------- | ----------------------------- | ------------------------------------------------------------- | ------------------- |
| Player      | Pink, sky blue or white, cap  | Swings (3 s), stares after it (3), blames the wind, drives on | `golfer`, `golfbag` |
| Caddie      | White overall, green cap, bag | Carries, points, knows everything, says nothing               | New colours         |
| Forecaddie  | The same, no bag              | Walks ahead and finds the balls (S47)                         | New colours         |
| Starter     | Blazer, straw hat, clipboard  | Stands at tee 1 and says "you are late"                       | New colours         |
| Marshal     | White cart, flag on it        | Goes round, stops at the slow group                           | New cart            |
| Drinks cart | Cart with a striped roof      | Drives the course the wrong way round, so it meets everybody  | New cart            |
| Greenkeeper | Green overall, headphones     | Mows, rakes, cuts the hole. Hates you more than the police do | New colours         |
| Valet       | Red jacket                    | Runs to every car. Gives it back to whoever asks              | New colours         |
| Guard       | Black suit                    | At the gate, at night in a cart                               | New colours         |

### Machines

| Machine       | Size, m               | Where                             | When     | Note                                              |
| ------------- | --------------------- | --------------------------------- | -------- | ------------------------------------------------- |
| Golf cart     | 2.4 x 1.2 x 1.8 (S48) | Path and fairway, never the green | 08 to 18 | Real: 24 km/h, turns in 2.8 m (S48)               |
| Greens mower  | 2.3 x 1.8 (I)         | Greens                            | 06 to 09 | Straight up and down, then a ring                 |
| Fairway mower | 3 x 4 (I)             | Fairways                          | 06 to 11 | It leaves the stripes behind it                   |
| Rough mower   | 3 x 3.5 (I)           | Between the trees                 | 09 to 15 | Loud                                              |
| Bunker rake   | 1.8 x 1.5 (I)         | Sand                              | 06 to 09 | Leaves rings in the sand                          |
| Ball picker   | 3 x 3 (I)             | Driving range                     | All day  | In a cage. **Everybody aims at it.** The cart too |
| Sprinklers    | -                     | Everywhere                        | 05, 22   | Wet circles                                       |

**A real golf cart does 6.7 m/s. We sprint at about 7** ([map.md](../map.md), part 9). So ours needs 9 to 10, or nobody takes it.

## 7. The recipe

I tried two ways with a script, in rectangles and odd shapes (M):

| Way                                               | Works?                                                      | Verdict                |
| ------------------------------------------------- | ----------------------------------------------------------- | ---------------------- |
| Lay hole after hole by chance and push for long   | Yes, but the course looks different each time, often untidy | Good to **draw** plans |
| **Take a drawn plan, stretch it, push for short** | **7 of 7 shapes at the first try**                          | **Good for the map**   |

Others do the same thing in heavier ways: a loop of points round the clubhouse, then thousands of small pushes (V25, V26). A
study in Delft found that exact solving takes too long, and laying the first nine and then the rest by chance works better (R27).

### Which course on which land

| Free land      | What you get                                             | Smallest box    | Tested?                                            |
| -------------- | -------------------------------------------------------- | --------------- | -------------------------------------------------- |
| 24 ha and more | 18 holes, par 72. With a range from 27 ha                | 2 x 400 x 300   | Yes, without range                                 |
| 19 to 24 ha    | 18 short holes. **I would still take 9, and add villas** | 2 x 360 x 265   | Yes, without range                                 |
| 12 to 19 ha    | **9 holes, par 36, range, ponds, yard**                  | 420 x 300       | Yes. With range and yard at 460 x 330              |
| 10 to 12 ha    | 9 holes, par 36, no range                                | 380 x 270       | Yes. 360 x 260 failed by 5 m                       |
| 6.5 to 10 ha   | 9 holes, par 31: four par 4, five par 3                  | 300 x 215       | Yes. 280 x 200 failed by 3 m                       |
| 4 to 6.5 ha    | 9 par 3 holes, or 5 real ones                            | About 230 x 175 | No. A real one of 501 m, with range, has 4 ha (V4) |
| Under 4 ha     | Only a driving range (3 ha, V4) or a putting green       | -               | No                                                 |

- All with 45 m between holes. With 40 m, par 36 fits in 9.2 ha and par 31 in 5.6 ha. That costs the trees.
- "Failed" means: not found in four tries. A better plan by hand may be a little smaller.
- **Why not a quarter of the real 30 ha, so 7.5?** The clubhouse, the trees and the safe strip stay almost full size.

### Step by step, for 9 holes

| #   | Step               | How                                                                                                                                                                                          |
| --- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Take the land**  | The area in one piece. Take off hills over 10% and what is narrower than 50 m. Is there a road at an edge? Then that is the bottom                                                           |
| 2   | **Clubhouse**      | 110 x 62 m against the road, as close to the middle of that edge as fits. Then range and yard beside it, on the side with most room                                                          |
| 3   | **Pick a plan**    | 3 plans, drawn by hand, each also mirrored: 6 courses. The seed picks. With sea at a side, only plans with hole 5 on that side                                                               |
| 4   | **Stretch it**     | A plan is 9 lists of 2 to 4 points, as parts of the width and depth of its box. Lay it over the box of the land. Where the land is narrower, press each row of points together               |
| 5   | **Push it right**  | 4,000 times: take a hole, move it or one point by up to 10 m. Keep it when the sum of all faults gets smaller, and early on also when it gets a little larger. See the faults below          |
| 6   | **Read the par**   | From the length: under 105 m par 3, to 215 par 4, above that par 5. The sum must be 34 to 37                                                                                                 |
| 7   | **Fairway**        | Not for par 3. Round off the bends. Start 25 m after the tee. 10 m to both sides, 13 at the bend, 8 at the green. On the inside of a bend a quarter less                                     |
| 8   | **Green and tees** | Green: a blob of 8 to 11 m radius, longer in the direction of play. Flag not in the middle, 3 m from the edge or more. Tees: first box on the point, the others 12 and 24 m further on       |
| 9   | **Sand**           | Green: 2, left and right, centre at the radius of the green plus 5 m, one 6 m further forward. Bend: 2 outside, 14 m from the line, 13 m apart. Drop one that is within 14 m of another hole |
| 10  | **Water**          | Find the 2 spots furthest from all lines. The biggest gets the irrigation pond: a blob that keeps 12 m from every line. A small one between the last green and the terrace                   |
| 11  | **Path**           | From tee to green, 15 m to the right of the line, outside the bend. Then straight to the next tee. Bridge where it meets water                                                               |
| 12  | **Trees**          | Only further than 20 m from every line. In the strip between two holes: a row. In the corners: a small wood. None in the last 30 m before a green                                            |
| 13  | **Small things**   | Toilets where most tees and greens are close, halfway house at tee 6, shelter far away, benches, markers, stakes, bells                                                                      |
| 14  | **Edge**           | Hedge or white fence. Net along the range. Villas from 35 m off the lines, with their back to the course                                                                                     |
| 15  | **Check**          | The list below. Wrong? The next plan. All six wrong? One line lower in the table above                                                                                                       |

**The faults of step 5**, in metres too short, squared and added up:

| Fault                                       | Limit                                                         |
| ------------------------------------------- | ------------------------------------------------------------- |
| Two holes too close                         | 45 m. 37 when one of them is a tee or green, 30 when both are |
| Too close to the edge                       | 25 m, at a tee or green 18                                    |
| Too close to clubhouse, range, yard         | 22 m, at a tee or green 14                                    |
| Too long or short                           | The table in part 2                                           |
| Bend too sharp, or a piece too short        | 50°, 42 m                                                     |
| Too far to walk to the next tee             | 75 m                                                          |
| Tee 1 or green 9 too far from the clubhouse | 45 m                                                          |

**How the stretching did** (M, clubhouse in, range and yard out)

| Land                           | Hectares | Worst fault before | After the pushing | Length  |
| ------------------------------ | -------- | ------------------ | ----------------- | ------- |
| 460 x 330                      | 15.2     | 0 m                | 0 m               | 1,362 m |
| 420 x 300                      | 12.6     | 4 m                | 0 m               | 1,361 m |
| 400 x 400                      | 16.0     | 4 m                | 0 m               | 1,452 m |
| 560 x 300                      | 16.8     | 13 m               | 0.1 m             | 1,673 m |
| 600 x 450                      | 27.0     | 31 m               | 0 m               | 1,739 m |
| 480 x 360, one corner cut off  | 16.4     | 65 m               | 0 m               | 1,508 m |
| 520 x 360, two corners cut off | 15.8     | 57 m               | 0 m               | 1,539 m |

**Watch out**

- **Time.** One push round took 1 to 1.4 seconds in my slow script (M). An island may take 2 (map.md). Stop as soon as all faults are 0, and look only at holes that are close.
- **The same on every phone.** My script used functions that may differ per browser. In the game only `+ - * /`, the root, and our own `sin` and `cos`. Test the bend with a product of two directions, not with an angle.
- I did not try land with a hollow side, such as a bay that cuts in deep. Step 15 catches it.

**For 18 holes:** cut the land in two from the road up, with the clubhouse on the cut. One plan left, one plan right, the right
one mirrored. One nine then runs clockwise and the other the other way, just as in the figure eight. Each half needs 360 x 265 m or more (M).

### When there is little room, leave out in this order

1. Driving range.
2. Helipad.
3. Greenkeepers' yard: a shed behind the clubhouse.
4. Second pond.
5. Halfway house and shelter.
6. Villas along it.
7. Par 5s become par 4s.
8. Half of the par 4s become par 3s.
9. Trees between holes.
10. Holes: 9, then 5.

**Never leave out:** sand at each green, flags, two sorts of green, the bend in at least two holes, the clubhouse with its terrace.

### The check list

| Check                                                             | Hard? |
| ----------------------------------------------------------------- | ----- |
| No line crosses another line, a road or a building                | Yes   |
| No faults over 1 m in step 5                                      | Yes   |
| You can drive with a cart from the clubhouse to all tees and back | Yes   |
| Two car ways in: the gate, and the yard                           | Yes   |
| 2 or 3 par 3s, not first, not last, not beside each other         | Yes   |
| Holes in at least 5 of 8 directions                               | No    |
| One bend left and one right at least                              | No    |
| Water at 2 holes or more, sand at all                             | No    |

### Where it goes on our map

- **A big block of the rich side is 400 to 600 m wide, with main roads round it** ([map.md](../map.md)). One course fills one big block. No street may cut it.
- 15 ha is 4 to 9% of the rich side of a hub, which has 160 to 380 ha (M, from the shares in map.md).
- **Advice: a park kind of its own**, made by a file of its own, as `sports.ts` is. That one also tries 25 places and keeps the best (M).
  Other parks are open to all. This one has a fence and a gate, so it can never be one of the normal ones.
- It counts as the landmark of its district. At most one on an island.
- I did not measure how large the free areas in the rich zone really are on our maps. **Do that first.**

## 8. Ideas for the game

Only ideas. Nobody has decided on them.

**Drive and wreck**

- Golf cart: slow, silent, turns on a coin, tips over on a slope.
- Cart race over 9 holes, as many carts as there are players.
- Ruin the greens: doughnuts on all nine for a bonus, and the greenkeeper comes on the big mower.
- Drive the ball picker over the range while everybody aims at you.
- Bunker as a trap: cars sink in and crawl, carts do not.
- Jump over the cove of hole 5 with a car.
- Sprinklers put out fire, and make the grass slippery.

**Play**

- Play one hole: aim, hold, let go. Closest to the flag wins the pot.
- Bet with a rich stranger. They cheat. So can you: kick the ball.
- Hit a moving car on the coast road for a prize.
- A hole in one opens the good whisky for the whole team.
- A club as a weapon. It bends after ten hits.

**Steal**

- Lockers: watches, car keys, a wedding ring that somebody hides.
- Wear the red jacket: people give you their car.
- Wear the caddie suit: nobody sees you, and you hear where the money is.
- Trophy room at night: heavy gold, one guard in a cart, one way through the cellar.
- Fill the bag of a member with your loot, and let them carry it past the police.
- Dive for balls in the pond at night. Some of them are not balls.

**Jobs and people**

- The deal of the mayor happens on hole 7, the only place without cameras.
- Bury something in a bunker. Dig up something else.
- Take the helicopter on match day.
- Members club: get in by paying, by a friend, or by the hedge.
- Dress code at the gate. A stolen pink shirt is enough.

In another big crime game golf is 9 holes, par 36, open from 6:00 to 18:00, with four water hazards and a broken bridge as a jump (S49). People use the carts for
everything but golf. So: **the place has to be fun without playing golf.**

## 9. The proposal: one course of 9 holes

**Bad Lie Country Club.** "No jeans. No cash. No witnesses." (A bad lie is a ball in a bad spot. I did not check the name as a trademark.)

460 x 330 m, 15.2 ha, resort by the sea. The road runs along the bottom, the sea lies at the right.

| Hole    | Par    | Ours, m   | Real would be, m | Plays to   | Bend                       | Hazards                                                                              |
| ------- | ------ | --------- | ---------------- | ---------- | -------------------------- | ------------------------------------------------------------------------------------ |
| 1       | 4      | 158       | 316              | North-west | Right, 40°, after 111 m    | Road on the left, sand outside the bend, 2 at green                                  |
| 2       | 4      | 168       | 336              | North      | Right, 38°, after 100 m    | Villas on the left, sand outside the bend, 2 at green                                |
| 3       | 3      | 84        | 168              | South-east | None                       | 2 at the green                                                                       |
| 4       | 5      | 253       | 506              | East       | None, almost straight      | 2 in the fairway, 2 at the green, cliff behind it                                    |
| 5       | 3      | 75        | 150              | South      | None                       | **36 m over the cove**, 2 at the green                                               |
| 6       | 4      | 182       | 364              | North-west | Left, 40°, after 100 m     | Sand outside the bend, pond behind the green                                         |
| 7       | 4      | 157       | 314              | South-west | Left, 23°, after 109 m     | Pond on the left, 2 outside the bend, 2 at green                                     |
| 8       | 5      | 244       | 488              | East       | Right, 36°, and right, 43° | Pond on the left, 2 outside the first bend, 2 at green                               |
| 9       | 4      | 162       | 324              | West       | None, almost straight      | Pond before the terrace on the left, 2 in the fairway, 2 at green. Everybody watches |
| **All** | **36** | **1,483** | **2,966**        |            |                            | 32 bunkers, water at 5 holes                                                         |

One character is 5 m wide, one line is 10 m deep. North is up.

```text
^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^ ~~
  ^   ^       ^   ^   ^   ^   ^   ^   ^                  o  o                             ~~
^   ^  o:G2:        ^   ^   ^   ^         ::::::::::::::::::::::::::::::::::::::::::::o   ~~
  ^    :::::o         ^   ^   ^     T4    ::::::::::::::::::::::::::::::::::::::::::::G4: ~~
^      ::::     T3          ^   ^        :                                             o  ~~
  ^   ::::                    ^   ^       ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ~~
^    ::::   ^                  o    ^   ^S  ^       ^   ^   ^   ^   ^   ^   ^   ^   ^   ^ ~~
   o:::::     ^   ^                   ^   ^           ^   ^   ^   ^   ^   ^   ^           ~~
^  o::::    ^   ^   ^          G3   ^       :    T7         ^   ^   ^   ^   ^   ^   T5    ~~
    ::::  ^   ^   ^   ^   ^   o         ::::::       ::o:         ^   ^   ^   ^           ~~
^   ::::    ^   ^   ^   ^   ^      ::::::::::        :G6::::::::    o o ^   ^   ^         ~~
  ^  ::::     ^   ^   ^   ^    ::::::::::  ~~~~~~~^    o ::::::::::::::   ^   ^      ~~~~~~~
^     ::::  ^   ^   ^   ^  o::::::::     ~~~~~~~~~~~^           :::::::::   ^   ^   ~~~~~~~~
  ^   ::::    ^   ^   ^  o::::::      ^   ^ ~~~~~         ^   ^       :::::   ^      ~~~~~~~
^   ^  ::::     ^   ^   ::::::       o  o       :::::::::       ^   ^  :::::    ^         ~~
  ^    :::::  ^   ^   o:::::        ::::::::::::::::::::::::      ^     :::::     ^      o~~
^   ^   :       ^     :G7:o       ::::::::::::::        :::::::     ^     :::::     o G5  ~~
  ^   ^           ^             ::::::            ^   ^    :::::::o   ^    :::::          ~~
^   ^      T2   ^   ^   ^     :::::     ^   ^   ^   ^   ^     :::G8:    ^    ::     ^   ^ ~~
                  W   ^     :::::     ^   ^   ^   ^   ^   ^     o:::  ^   ^           ^H  ~~
  ::::o ^       ^   ^       :::     ^   ^   ^   ^   ^   ^   ^           ^   ^    T6     ^ ~~
  :G1::   ^   ^   ^               ^   ^   ^   ^   ^   ^   ^   ^   ^   ^   ^           ^   ~~
^ o:::::    ^   ^   ^   T8      ^            o o                        ^   ^   ^   ^   ^ ~~
    ::::      ^   ^           ^      o:::::::::::::::::::::::::::         ^   ^   ^   ^   ~~
^  o ::::       ^   ^   ^   ^   ^  ::G9::::::::::::::::::::::::::    T9     ^   ^   ^   ^ ~~
  ^ o ::::::      ^   ^   ^   ^       o   ~~~~~~                          ^   ^   ^   ^   ~~
^       ::::::::    ^   ^   ^   ^   ^   ^   ^   ^   ^   ^gg ^   ^   ^   ^   ^   ^   ^   ^ ~~
  ^   ^    :::::::::      ^   ^  ______________________   ^   ^   ^   ^   ^   ^   ^   ^   ~~
^   ^   ^      :::::::::    ^   ^PPPPCCCCCCCCCCCCPPPPPP ^t---------------------------   ^ ~~
  ^   ^   ^   ^    ::::          PPPPCCCCCCCCCCCCPPPPPP  t---------------------------YYYYYYY
^   ^   ^   ^   ^          T1   ^PPPPPPPPPPPPPPPPPPPPPP ^t---------------------------YYYYYYY
  ^   ^   ^   ^   ^              PPPPPPPPPPPPPPPPPPPPPP  t---------------------------YYYYYYY
^   ^   ^   ^   ^   ^   ^       ^PPPPPPPPPPPPPPPPPPPPPP ^t---------------------------YYYYYYY
============================================ road ==========================================
```

| Sign | Is                    | Sign | Is                          | Sign | Is                 |
| ---- | --------------------- | ---- | --------------------------- | ---- | ------------------ |
| `T1` | Tee of hole 1         | `C`  | Clubhouse                   | `H`  | Halfway house      |
| `G1` | Green of hole 1       | `_`  | Terrace                     | `W`  | Toilets            |
| `:`  | Fairway               | `P`  | Drive, car park, cart barn  | `S`  | Shelter            |
| `o`  | Sand                  | `t`  | Where you hit, on the range | `gg` | Practice green     |
| `~`  | Sea, cove, ponds      | `-`  | Driving range               | `Y`  | Greenkeepers' yard |
| `^`  | Trees. Empty is rough | `=`  | Road                        |      |                    |

**The lines in metres**, from the corner at the bottom left: x to the right, y up. The drawing is made from these (M).

| Hole | Points                                      | To the next tee |
| ---- | ------------------------------------------- | --------------- |
| 1    | (137, 24) (39, 76) (21, 120)                | 44 m            |
| 2    | (58, 144) (27, 239) (50, 303)               | 37 m            |
| 3    | (83, 286) (157, 247)                        | 53 m            |
| 4    | (183, 293) (284, 301) (352, 300) (436, 295) | 55 m            |
| 5    | (424, 241) (434, 167)                       | 49 m            |
| 6    | (410, 124) (353, 206) (274, 228)            | 31 m            |
| 7    | (250, 248) (151, 202) (119, 167)            | 59 m            |
| 8    | (124, 108) (187, 168) (277, 180) (331, 141) | 57 m            |
| 9    | (349, 87) (245, 91) (187, 86)               | -               |

| Thing                  | Middle, or corners      | Size                                   |
| ---------------------- | ----------------------- | -------------------------------------- |
| Clubhouse with terrace | x 165 to 275, y 0 to 62 | Building 60 x 26 in it, terrace on top |
| Driving range          | x 285 to 425, y 0 to 48 | You hit to the east                    |
| Greenkeepers' yard     | x 425 to 460, y 0 to 38 | Own gate on the road                   |
| Practice green         | (292, 62)               | 18 across                              |
| Pond in the middle     | (232, 206)              | 52 x 26                                |
| Pond at the terrace    | (225, 72)               | 36 x 12                                |
| Cove                   | (444, 204)              | 44 x 36, open to the sea               |
| Halfway house          | (438, 140)              | At the cliff                           |
| Toilets                | (92, 140)               | Close to green 1 and 7, tee 2 and 8    |
| Shelter                | (205, 268)              | Between hole 3, 4 and 7                |
| Starter                | (152, 40)               | Sees tee 1                             |
| Helipad                | No place in this plan   | Lay it on the range or on the roof     |

**What I checked (M)**

| Check                                                               | Result                                                           |
| ------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Every limit of step 5, with range and yard, and the bends of part 2 | All met                                                          |
| Way from green to next tee crosses another hole                     | Never                                                            |
| Sand within 14 m of another hole                                    | None of the 32                                                   |
| Ponds to the middle of holes 6, 7, 8 and 9                          | 26, 14, 18 and 11 m                                              |
| All ways between holes together                                     | 386 m. With the holes 1.9 km: 3 to 5 minutes by cart             |
| Directions                                                          | North-west 2, north, east 2, south-east, south, south-west, west |
| Fairway                                                             | 2.2 ha, 14% of the land                                          |

**Fact or proposal?**

| Fact (from sources)                                     | Proposal (mine)                                       |
| ------------------------------------------------------- | ----------------------------------------------------- |
| Par by length, 2-5-2 for par 36, no par 3 first or last | Half the length for all holes                         |
| Clubhouse on the road, tee 1 and green 9 beside it      | 45 m between holes, 20 m of fairway, 250 m² of green  |
| Clockwise, so misses land inside                        | This plan, its name, its sizes and its colours        |
| Sand outside the bends and at the front of the greens   | How many people, and what they do                     |
| 9 holes of 1,503 m fit on 12.1 ha, with a range         | 10 and 6.5 ha as smallest. Measured, but in my script |

The plan is my own. I made it with the rules above, and did not trace a real course.

### What has to be made

| New                                                    | Hard (I) | We have (M)                                                   |
| ------------------------------------------------------ | -------- | ------------------------------------------------------------- |
| Ground: green, fairway with stripes, semi-rough, rough | M        | `pitch`, `sand`, `water`, `paved`, `hedge`, `fence`, `planks` |
| Flag, tee markers, stakes, bench with ball washer      | S        | `bench`, `bush`, `tree`, `palm`                               |
| Golf cart, and two with another roof                   | M        | 49 vehicles, no cart                                          |
| Mowers, ball picker                                    | M        | Tractors that go round                                        |
| Big clubhouse                                          | M        | `clubhouse`, small, for sports parks                          |
| Range with places, nets, balls                         | S        | `fence`                                                       |
| Bridge for carts                                       | S        | Paths that lie on water like a little bridge                  |
| Clothes for caddie, valet, starter, greenkeeper        | S        | `golfer` with a `golfbag`                                     |
| Helipad                                                | -        | `helipad`, `heli`                                             |

## 10. Questions for the owner

| #   | Question               | Options, advice first                                                                        |
| --- | ---------------------- | -------------------------------------------------------------------------------------------- |
| 1   | How large?             | **9 holes on about 15 ha** / 18 holes on 24 ha or more / 9 short ones on 7 ha                |
| 2   | What is it on the map? | **A thing of its own in the ultra rich area** / one of the parks                             |
| 3   | Which look?            | **Resort by the sea** / links with dunes / desert / each island another                      |
| 4   | Can you walk in?       | **Yes, over the hedge. By the gate only if you look rich** / open to all / a fence all round |
| 5   | Can you play golf?     | **First only the place and the cart, golf later** / one hole at once / never                 |

## 11. What I could not find or check

- **An official safe distance.** There is none in public. European architects have a booklet for members only (R10).
- **Width of mowing stripes, size of a valet drive, gate and cart bridge:** nothing found.
- **Tee boxes:** how far apart they lie. 12 m is mine.
- **Pages that refuse my reader:** the USGA, the codes of Oro Valley and Princeton, the court case with the 15°. All of those are S.
- **The room tables of the American clubhouse guide are pictures.** I took the rooms of a city plan instead (V18).
- **How many people a very rich club employs:** only lists of jobs (S47).
- **How it feels.** Nothing is drawn in the game or driven on. 20 m of fairway may feel narrow in a sports car, or too wide on foot.
- **How large the free areas in our rich zone are**, and hills under a course. Not measured.
- The survey is of American courses, and from 2015. The numbers of courses in Asia or Europe can differ.
- My scripts are not kept. The points in part 9 are all you need to draw the plan again.

## Sources

**Land and routing.** 1 [American golf architects, how a course is developed](https://asgca.org/wp-content/uploads/2021/03/qa-development-process-final.pdf) · 2 [Hidden Valley Lake, market study with the kinds of layout](https://www.hvla.com/ResourceCenter/Download/41435~2074422) · 3 [American greenkeepers, land use survey of 2015](https://www.gcsaa.org/docs/default-source/Environment/phase-2-land-use-survey-full-report.pdf?sfvrsn=c750ea3e_2) · 4 [R&A, Golf for smaller spaces](https://shanxminigolf.com.au/wp-content/uploads/2024/10/RA-Golf-For-Smaller-Spaces-Guide.pdf): **the best one for us** · 5 [Scott Macpherson, design principles](https://www.scottmacphersongolfdesign.com/philosophy/design-principles/) · 6 [Jeff Brauer and others on routing](https://www.golfclubatlas.com/forum/index.php?topic=40733.0) · 8 [Width between houses](https://golfnewsstoriesonline.com/news/all/golf_news/hedin_d_rooftops_asks_what_is_a_safe_golf_course_corridor_width_within_housing.html) · 9 [Is 100 m enough?](https://www.golfclubatlas.com/forum/index.php?topic=48596.0) · 10 [Safety standards](https://www.golfclubatlas.com/forum/index.php?topic=42390.0) · 11 [LINKS Magazine on routing](https://linksmagazine.com/architecture-101-routing/) · 12 [The figure eight](https://www.halphillips.net/the-figure-eight-how-to-get-more-beach-in-your-golf) · 29 [Desert, limit on grass](https://www.quinterogolf.com/blog/how-much-land-does-it-take-to-build-a-golf-course/) · 30 [Side for houses](https://quizlet.com/262796404/clartop-flash-cards/) · 37 [Hurdzan's rules, second hand](https://danbubanygolf.com/golf-course-design-rules-of-thumb/) · 38 [Court case with the 15°](https://law.justia.com/cases/massachusetts/supreme-court/2022/sjc-13297.html). Seen, not used above: [Oro Valley](https://orovalley.town.codes/ZC/24.6), [Princeton](https://ecode360.com/36766548)

**The hole.** 7 [Jeffrey Brauer, cart paths, 2004](https://archive.lib.msu.edu/tic/gcnew/article/2004nov24.pdf) · 13 [Michael Hurdzan, design, 1985](https://archive.lib.msu.edu/tic/holen/article/1985sep12.pdf) · 14 [Cornish and Robinson, bunkers, 1978](https://archive.lib.msu.edu/tic/golfd/article/1978aug14.pdf) · 15 [Jonathan Gaunt, bunkers](https://www.nationalclubgolfer.com/club/features/golf-course-bunkers-jonathan-gaunt-evaluation/) · 16 [R&A, course condition](https://assets.randa.org/c42c7bf4-dca7-00ea-4f2e-373223f80f76/e6bdf791-b035-4cbc-89c9-a9ef12d81267/Course%20Condition%20and%20Playability%20Guidelines.pdf) · 31 [USGA, size of tees](https://www.usga.org/content/dam/usga/pdf/imported/course-care/020301.pdf) · 32 [USGA, guide for committees](https://www.usga.org/content/dam/usga/images/course-care/a-guide-for-green-committee-members-updated-3-25-2015.pdf), [heights and widths in a big match, 2011](https://gsrpdf.lib.msu.edu/?file=%2Farticle%2Fanon-open-6-10-11.pdf), [semi-rough](https://gsrpdf.lib.msu.edu/?file=%2Farticle%2Foatis-waste-7-26-13.pdf) · 33 [Flagstick](https://thegolfnewsnet.com/ryan_ballengee/2021/05/14/how-tall-is-golf-flagstick-what-is-minimum-recommended-height-110242/), [hole](https://lazar.golf/en/blog/common-golf-terms), [markers](https://www.caddiehq.com/resources/what-are-the-distance-markers-on-a-golf-course) · 34 [Bunker sizes](https://golfclubatlas.com/feature-interview/bob-randquist-cgcs-part-i-november-2004/), [bunker depth](https://www.golfcourseindustry.com/article/should-bunkers-be-fair---design-concepts--/) · 35 [USGA, cart paths](https://www.usga.org/content/usga/home-page/course-care/green-section-record/62/issue-02/cart-path-talking-points.html) · 36 [Stakes](https://www.randa.org/en/rog/committee-procedures/2)

**Buildings.** 17 [American air force, golf clubhouses, 2004](https://www.discountpdh.com/wp-content/themes/discountpdh/pdf-course/how-to-design-golf-clubhouses.pdf) · 18 [Seattle, golf master plan, 2009](https://www.seattle.gov/documents/Departments/ParksAndRecreation/PoliciesPlanning/Plans/Seattle%20Golf%20Master%20Plan.pdf) · 19 [McMahon Group, greenkeepers' yard](http://mcmahongroup.blogspot.com/2009/05/golf-maintenance-design-criteria.html) · 20 [A driving range made new, 2008](https://archive.lib.msu.edu/tic/golfd/article/2008jan88.pdf) · 39 [Clubhouse of 52,000 square feet](https://clubandresortbusiness.com/club-clubhouse/dove-canyon-golf-club/), [another of 50,000](https://www.jhlconstructors.com/project/colorado-golf-club-clubhouse/), [the largest](https://linksmagazine.com/10-of-golfs-most-impressive-u-s-clubhouses/), [size of shops](https://golfclubhousedesign.com/size-matters-the-art-of-right-sizing-a-golf-clubhouse/) · 40 [Toilets](https://www.vgminsurance.com/blog/post/2017731making-your-members-and-guests-safe-and-comfortable-on-the-course), [halfway house](https://www.scribd.com/document/516158925/GolfClubhouseDesign), [shelters](https://www.dehn-international.com/sites/default/files/media/files/shelters-wp028-e.pdf) · 41 [Yard for 9 holes](https://citizenportal.ai/articles/7421723/illinois/dupage-county/villa-park/consultants-recommend-larger-relocated-maintenance-facility-at-sugar-creek-golf-course-floodplain-limits-site-options) · 42 [Pond of 3.4 acres](https://www.srbc.gov/waav/Search/getdocket?projectnumber=20030201&documenttype=Approval&isabre=False), [pond of 10.2 acres](https://www.srbc.gov/waav/Search/getdocket?projectnumber=20030403&documenttype=Approval&isabre=False) · 43 [Helipad rules](https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_150_5390_2D_Heliports.pdf), [the numbers](https://www.tarmacview.com/glossary/helipad/)

**Looks, people, machines.** 21 [Mowing patterns](https://www.reesinkturfcare.co.uk/insider-knowledge/understanding-fairway-mowing-patterns-in-golf-course-maintenance/) · 22 [Green fairways in a brown winter](https://gcmonline.com/course/environment/news/overseed-golf-course-fairways) · 23 [One morning with a crew](https://www.wncgolfinsider.com/p/fog-headlamps-and-a-90-minute-head-start-one-morning-with-the-asheville-muni-maintenance-crew) · 24 [A day in the life, Florida, 1997](https://archive.lib.msu.edu/tic/flgre/article/1997spr38b.pdf) · 28 [Kinds of course](https://learn-golf.co.uk/guides/golf-course-types-explained/), [links and parkland](https://lynxgolfusa.com/blogs/lynx-golf-blog-1/types-of-golf-courses-links-parkland-explained) · 44 [Finding courses from space](https://link.springer.com/chapter/10.1007/978-3-319-71589-6_48) · 45 [Paspalum, Hawaii, 2008](https://www3.ctahr.hawaii.edu/oc/freepubs/pdf/TM-1.pdf) · 46 [Time between groups](https://www.usga.org/content/usga/home-page/articles/2021/12/anatomy-of-a-four-hour-round.html), [R&A advice, second hand](https://bestjapafood.com/how-long-does-golf-18-holes-take/) · 47 [Caddies](https://gonggolf.com/golf-rules-etiquette/golf-tipping-guide/), [jobs in a club](https://www.pga.com/story/golf-jobs-15-different-jobs-at-a-golf-course) · 48 [Golf cart, data sheet](https://www.thegolfcartstore.com/images/stories/documents/Fleet%20Electric%20Car%20Brochure.pdf)

**Generators and games.** 25 [A generator checked against 200 real courses](https://github.com/addisonolmsted/procedural-golf-course-generator) · 26 [LazyGolf, design](https://github.com/va1erian/lazyos/blob/HEAD/docs/golf-course-generator.md) · 27 [Automatic routing, Delft, 2022](https://repository.tudelft.nl/record/uuid:4007f5ae-cd6e-45a5-9cbc-e5d50e82ef35) · 49 [Golf in Grand Theft Auto V](https://www.gtaboss.gg/gta-5-online/guides/everything-you-need-to-know-about-gta-v-online-golf)
