# Airports

Study for the map generator, 2026-12-23. **V** = read or measured on a source.
**I** = inferred or from memory. "OSM" = measured here on OpenStreetMap: 80
ground outlines, 69 of them with runways, taxiways and terminals, and 25
islands. OSM gate counts can miss some gates. Adds to
[08b](08b-airports-highways-countryside.md).

## What makes it look real

1. Bent taxiways. About half of all taxiway length runs off the runway's axis, a third is in a curve (V).
2. Every junction opens like a trumpet: the pavement is up to 1.6 times as wide in a corner (V).
3. Slanted fast exits at about 30 degrees, next to square ones (V).
4. The ground is a ragged shape. It fills 57% of the rectangle around it, with some 35 corners (V).
5. The terminal is a thin bent, branched or Y shape: big ones fill 26% of their rectangle (V).
6. Planes stand in a fan around that shape, noses in, about 45 m apart (V).
7. The terminal is off centre: about 0.2 of the runway length from the middle (V).
8. Two runways rarely cross at 90 degrees: 38 to 74 is normal, 55 the middle (V).
9. Parallel runways differ in length and are shifted along each other (V).
10. Much more grass than concrete: aprons are 8 to 9% of the ground (V).
11. Landside is round: a loop road with car parks inside it (I).
12. Hangars, cargo and fuel stand in small groups, each group turned a little (I).

**So yes: the curves are the main thing we miss.** Ours has only square taxiways of one width.

## Layout families

| Family            | Recognise it by                                   | Examples (OSM, V)                                           | When a city has it (I)               |
| ----------------- | ------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------ |
| Small airfield    | Short strip, grass, sheds, rows of tiny planes    | Hilversum 3 grass strips 620 to 718 m, Santa Monica 1,060 m | Small town, or a second field        |
| City strip        | One runway, long thin ground, houses at the fence | London City 1,498 m on 49 ha, San Diego 2,863 m on 265 ha   | Old airport, city grew round it      |
| Crossing or V     | X or V, terminal in the wide corner               | Washington National 30 and 33°, LaGuardia 90°, Hamburg 78°  | Old, wind from two sides             |
| Close parallels   | Two runways 210 to 320 m apart                    | Nice 309 m, San Francisco 228 m (two pairs, crossing)       | Busy, no land left                   |
| Wide parallels    | Terminal between two runways, 1 to 2.3 km apart   | Munich 2,285 m, Heathrow 1,407 m, Oslo 2,092 m              | Big city, new site outside           |
| Runway in the sea | A strip or island with taxiway bridges            | Macau, Kansai 3,997 m, Genoa 2,912 m                        | Mountains or city leave no flat land |
| Seaplane base     | Floating docks and one hut, no runway             | Vancouver Harbour 1.2 ha                                    | Harbour city                         |
| Military or cargo | Very wide concrete, few buildings, big sheds      | Miramar 3,989 x 61 m, Liege 3,684 m                         | Edge of a bigger city                |

## Runways

| Size of airport    | Length         | Width    | Shoulder, each side | Blast pad     | Clear ground past the end | Mark |
| ------------------ | -------------- | -------- | ------------------- | ------------- | ------------------------- | ---- |
| Airfield           | 400 to 1,000   | 18 to 23 | 3                   | 18 x 24       | 73                        | V    |
| Small, turboprops  | 1,000 to 1,600 | 23 to 30 | 3 to 6              | 46 to 61 long | 91 to 183                 | V    |
| City, short jets   | 1,500 to 2,300 | 30 to 45 | 6 to 7.6            | 61 x 43       | 240 (US 305)              | V    |
| Big, long distance | 2,700 to 4,000 | 45 to 60 | 7.6 to 10.7         | 122 x 67      | 240 (US 305)              | V    |

| Topic           | Finding                                                                                                   | Mark |
| --------------- | --------------------------------------------------------------------------------------------------------- | ---- |
| Close parallels | Measured 151 to 498 m, most 211 to 320                                                                    | V    |
| Wide parallels  | Rule: 760 m to start and land apart, 1,035 m to land side by side. Measured 598 to 2,300 m, Schiphol more | V    |
| Stagger         | Shifted along each other by 0.08 to 0.31 of the length, middle 0.14; Manchester 0.5                       | V    |
| Angle           | 43 angles: a quarter below 38°, middle 55°, a quarter above 74°. 27 really cross, 16 are a V              | V    |
| Wind            | The runways together must be usable 95% of the time. So a second direction where wind changes             | V    |
| Coast           | At 9 of 12 seaside airports both ends of the main runway lie 26 to 370 m from the water                   | V    |
| Threshold       | "Piano keys", 30 x 1.8 m each: 12 on a 45 m runway, 16 on 60 m (V); 4, 6, 8 on 18, 23, 30 m (I)           | V, I |
| Aiming point    | 2 fat bars, 45 to 60 m long, 300 m in (400 m on long runways, 250 m on short)                             | V    |
| Centre line     | 30 m stripe, 20 m gap (rule: 50 to 75 m together)                                                         | V, I |
| Runway number   | White, between keys and centre line. Heading divided by 10; L, C, R for parallels                         | I    |
| Unused ends     | Yellow chevrons on blast pads; white arrows before a moved threshold                                      | V, I |
| Rubber          | Black smear 150 to 700 m in from each end                                                                 | I    |

## Taxiways

| Measured (OSM, V)                       | Ground up to 150 ha (20) | 150 to 600 ha (24) | Over 600 ha (25)   |
| --------------------------------------- | ------------------------ | ------------------ | ------------------ |
| Length more than 4° off any runway axis | 47%                      | 56%                | 47%                |
| Length in curves                        | 32%                      | 32%                | 33%                |
| Curve radius, centre line (middle half) | 30 m (22 to 44)          | 38 m (25 to 68)    | 48 m (36 to 70)    |
| Runway to parallel taxiway              | 107 m (93 to 165)        | 181 m (121 to 195) | 182 m (122 to 192) |
| Slanted exits / square exits            | 25% / 44%                | 28% / 41%          | 37% / 35%          |
| Angle of slanted exits                  | 41°                      | 31°                | 27°                |

| Rule                       | Size                                                                                              | Mark |
| -------------------------- | ------------------------------------------------------------------------------------------------- | ---- |
| Width, small to big planes | 7.5, 10.5, 15, 23 m; shoulders 3 to 9 m each side                                                 | V    |
| Fast exit                  | 25 to 45°, best 30°. Curve radius 550 m (275 on short runways), then a straight                   | V    |
| Corner of 90°, big jets    | Centre line radius 28 m. Inner half of the pavement grows from 11 to 25 m, from about 90 m before | V    |
| Corner of 30 to 60°        | Centre line radius 34 m, inner half 17 to 22 m                                                    | V    |
| Taxiway to taxiway         | 44 m (A320 size), 76 m (big jets)                                                                 | V    |
| Taxiway to a building      | 26 m (A320 size), 43.5 m (big jets)                                                               | V    |
| Holding bay                | The last 60 to 100 m before the runway is 2 or 3 taxiways wide                                    | I    |
| Turn pad                   | No taxiway to the end? A round bulge there, and planes drive back on the runway                   | V, I |
| From above                 | Yellow centre line, paler shoulders, islands of grass between the exits                           | I    |

## Terminals

| Shape             | Measured (OSM, V)                                                 | Gates     | Fits (I)         |
| ----------------- | ----------------------------------------------------------------- | --------- | ---------------- |
| Shed              | Bar Harbor 59 x 26, Venice Lido 71 x 16 m                         | 0 to 2    | Airfield         |
| One block         | Rotterdam 168 x 65, Groningen 151 x 46 m                          | 5 to 12   | Small town       |
| Long thin pier    | London City 497 x 95 m, fills 23%                                 | 15        | City strip       |
| Bent or curved    | Hamburg's pier 567 x 122 m, fills 21%                             | 34 in all | City strip       |
| Fingers           | Brussels B 657 x 39, Copenhagen C 504 x 83, Portland C 380 x 44 m | 10 to 60  | Medium and big   |
| Y or X            | Hong Kong T1 1,311 x 690 m, fills 21%                             | 15 to 90  | In a wide corner |
| Satellite         | Munich 626 x 154, Los Angeles 504 x 82, Zurich E 511 x 76 m       | 10 to 50  | Hub              |
| Horseshoe or ring | Terminals round one loop road: Los Angeles, New York JFK (I)      | 100+      | Hub              |

- **Largest terminal:** 7,600 m² (small), 28,000 (medium), 75,000 (big), middle values (V). Near side 220, 420 and 410 m from the main runway (V).
- **Stands:** 37 to 55 m centre to centre at big airports, 28 to 33 for short planes (V). 2.4 to 3 stands per gate: the rest is open apron, reached by bus or stairs (V).
- **Jet bridge:** 21 to 45 m, middle about 30 (V). One per gate at the front left door, slightly slanted (I).
- **Space between two fingers:** stand + taxilane + stand, about 130 to 140 m for A320 size (I, from the clearances above).

## Landside

Distance to the main terminal, measured on 7 airports (OSM, V): Key West, London City, Rotterdam, Glasgow, Nice, Hamburg, Portland.

| Thing          | Distance and size                                                                   | Mark |
| -------------- | ----------------------------------------------------------------------------------- | ---- |
| Loop road      | One way, one end touches the kerb in front of the hall. Big ones: departures on top | I    |
| Garage         | 37 to 192 m; 91 x 57 to 165 x 161 m; Portland 7 floors                              | V    |
| Open car parks | Total 1 to 3 ha (tiny), 13 to 19 (medium), 42 (Portland). Far ones along the fence  | V    |
| Rail station   | 37, 38 and 124 m; Nice 800 m                                                        | V    |
| Hotel          | 56 to 195 m, one or two at the loop                                                 | V    |
| Rental cars    | 131 to 213 m, a low lot                                                             | V    |
| Control tower  | 2 to 250 m; Nice 800 m                                                              | V    |
| Fire station   | 61 to 570 m, Portland 1,300 m. On the airside, straight path to the runway          | V, I |
| Fuel tanks     | 600 m to 3 km, far from people, 2 to 6 round tanks                                  | V, I |
| Cargo          | 240 m to 1.3 km, at one end, trucks behind and planes in front                      | V, I |
| Hangars        | 16 x 13 m (small planes), 40 to 65 x 25 to 45 (medium), 140 x 80 to 140 (big)       | V    |
| Fence and road | Fence all round, one-lane road just inside, 2 or 3 service gates                    | I    |

## Outline of the ground

| Finding                                                                                                               | Mark |
| --------------------------------------------------------------------------------------------------------------------- | ---- |
| Fills 51 to 64% of its rectangle, middle 57%. Midway in Chicago is the odd one: 92%, city blocks                      | V    |
| Only 34 to 51% of the edge runs along or across a runway                                                              | V    |
| 18 to 53 corners (steps of 40 m or more)                                                                              | V    |
| Shapes: a long strip with a belly (one runway), a star or boomerang (two directions), a thick Z (staggered parallels) | I    |
| Why: the fence follows the runway ends, old fields, a river, a main road and houses bought one by one                 | I    |

## Size against city

People: the city itself, not the region. Passengers: busiest year in Wikidata, in millions. Rest: OSM. All V.

| Airport             | People         | Passengers | Runways | Longest | Ground   | Gates |
| ------------------- | -------------- | ---------- | ------- | ------- | -------- | ----- |
| Saba                | 2,300          | ?          | 1       | 400 m   | 7 ha     | 0     |
| St Barth            | 10,000         | ?          | 1       | 637 m   | 7 ha     | 0     |
| Alderney            | 2,200          | ?          | 3       | 863 m   | 29 ha    | 0     |
| Hilversum           | 91,000         | none       | 3 grass | 718 m   | 52 ha    | 0     |
| Key West            | 26,000         | 1.5        | 1       | 1,463 m | 54 ha    | 9     |
| Gibraltar           | 34,000         | 0.6        | 1       | 1,757 m | 51 ha    | 4     |
| Jersey              | 103,000        | 1.9        | 1       | 1,645 m | 114 ha   | 12    |
| London City         | (8.8 M)        | 5.1        | 1       | 1,498 m | 49 ha    | 15    |
| Wellington          | 216,000        | 6.4        | 1       | 2,041 m | 100 ha   | 33    |
| Bordeaux            | 273,000        | 7.7        | 2, X    | 3,091 m | 578 ha   | 21    |
| Nice                | 361,000        | 14.5       | 2       | 2,951 m | 338 ha   | 30    |
| Hamburg             | 1.9 M          | 17.6       | 2, X    | 3,642 m | 474 ha   | 34    |
| San Diego           | 3.3 M (county) | 25.3       | 1       | 2,863 m | 265 ha   | 54    |
| Washington National | 690,000        | 26.3       | 3, X    | 2,180 m | 292 ha   | 59    |
| Boston              | 676,000        | 43.5       | 6       | 3,064 m | 685 ha   | 113   |
| Munich              | 1.5 M          | 48.0       | 2       | 3,988 m | 1,550 ha | 165   |
| Schiphol            | 921,000        | 71.7       | 6       | 3,775 m | 1,829 ha | 140   |
| Los Angeles         | 3.9 M          | 88.1       | 4       | 3,935 m | 930 ha   | 148   |
| Atlanta             | 499,000        | 110.5      | 5       | 3,775 m | 1,132 ha | 201   |

**Fits over the measured airports (V):**

- Gates = 5.1 x (million passengers)^0.76. Very tight (r 0.96, 37 airports).
- Ground = 115 ha x (million passengers)^0.44 (r 0.72). Loose: old city airports are small.
- One runway is enough up to 25 or 30 million; with two the middle is 18, with four 57.
- **Islands** (25): longest runway = 530 m x (diameter in km)^0.56 (r 0.69). Diameter is that of a circle with the same land.
- On islands under 9 km across the ground takes 1.6% of the land (0.3 to 7.5%), and the runway is 0.28 of the diameter.

## The size rule

`S` = size of the island in km, the setting `hub-size`. In the code `S` = 2.56 x `plan.mean` / 1000.

**Runway length L = 480 m x S^0.56 x airport size.** That is what a real island
of the same size has (the fit gives 461). So the runway is not squeezed. What we
squeeze is the space around it: taxiway at 90 m, fast exits without the 550 m curve,
wide parallels at 690 m.

| S (km) | L (m) | Layouts                       | Ground          | Part of the land | Gates                             | Second runway  |
| ------ | ----- | ----------------------------- | --------------- | ---------------- | --------------------------------- | -------------- |
| 2      | 700   | Airfield                      | 19 ha           | 10%              | 0, 14 small                       | Grass, 390 m   |
| 3.5    | 950   | Town strip short, or airfield | 45 or 26 ha     | 8 or 4%          | 7 or 0                            | None           |
| 5.5    | 1,250 | Town strip, crossed, sea      | 59, 89, 71 ha   | 4 to 6%          | 11, 14, 15                        | Crossed: 900 m |
| 8      | 1,550 | Hub, crossed, sea             | 163, 110, 88 ha | 3 to 5%          | 40, 14, 15                        | Hub: 1,250 m   |
| 12     | 1,950 | Hub, two or four runways      | 205 or 286 ha   | 3 to 4%          | 40                                | 2 or 4 runways |
| 20     | 2,550 | Hub, four runways             | 374 ha          | 2%               | 40, or 52 with a second satellite | 4 runways      |

Today's airport is 105 ha, about 7% of the main island (I, from the code).

| Setting                    | Kind and start                                                        | Does                                                 |
| -------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------- |
| `airport-layout`           | Choice, "Let the map choose": airfield, town strip, crossed, sea, hub | Forces one layout                                    |
| `airport-size`             | 100%, 60 to 160                                                       | Multiplies L. Replaces the length and depth settings |
| `airport-traffic`          | 100%, 40 to 140                                                       | Share of the gates that is built                     |
| `airports`, `airport-life` | As now                                                                | A second airport is an airfield or a town strip      |

**Chances (I):** S under 3: airfield. 3 to 4.5: town strip 60, airfield 40. 4.5 to 7: town strip 35, crossed 35, sea 30.
7 to 10: hub 40, crossed 35, sea 25. Above 10: hub 80, sea 20. No room? Try the next layout, smaller last.
At these odds a normal main island (5.5) never gets the hub, only when forced: the hub is never smaller than k 1.

## Five layouts for the generator

**How to read them**

- Metres. (0, 0) is the middle of the ground, x along the main runway, **y inland**, the sea at negative y.
- `rect (x, y) w x d @a`: centre, width, depth, turned `a` degrees from +x towards +y.
- Stand `(x, y, a)`: centre and where the nose points. 0 = +x, 90 = inland, -90 = the sea.
- **Stretch:** k = L / 1,250 (airfield 700, hub 1,550). Multiply x of all points by k. Leave y. Buildings and stands keep their size, only their centre moves. Things marked **G** move as one piece: add (k - 1) x the G number to x.
- **After stretching** some taxilane ends no longer touch the line they started on. Slide that end along x until it does.
- **Limits:** a k outside the range given with a plan becomes the nearest end of that range.
- **Mirror** x at random. Then turn the whole plan to the coast, up to 15° off it (I).
- **Checked by a script** at several k in the range: no overlaps, everything on the ground, taxiways connected, all clearances below. Not checked: how it fits a real generated coast.

**Parts, the same in every layout**

| Part              | Size                                                                                                                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runway            | 45 wide, shoulders 7 each side, blast pad 60 x 60 past both ends. Airfield: 23, 0, 18 x 24                                                                                         |
| Taxiway, taxilane | 20 wide, corner radius 45. Airfield: 10 and 25                                                                                                                                     |
| **Trumpet**       | At every junction draw the taxiway three times: straight, and as a rounded corner to the left and to the right, each starting 70 m out, radius 45. Overlaps make the wide pavement |
| End of the runway | Second lane beside the last 80 m of the taxiway, 44 m from it, if there is room                                                                                                    |
| Stand             | 44 x 44, centres 47 or 48 apart, nose 4 m from the wall. Jet bridge 25 to 30 m                                                                                                     |
| Pier, hall        | Pier 22 wide, hall 40 to 44 deep                                                                                                                                                   |
| Clearances        | Building to runway line 100 (airfield 55), to taxiway line 26. Stand centre to taxiway line 46, to taxilane line 42                                                                |
| Loop road         | 10 wide, one way, corner radius 30, kerb along the hall                                                                                                                            |
| Grass             | Everything else. Fence 2 m and service road 7 m inside the outline                                                                                                                 |

### 1. Airfield

Small island or second airport. L 700 (k 0.86 to 1.35). 845 x 290 m, 19 ha.

| Part      | Plan                                                                                                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Outline   | (-420,-120) (-300,-145) (385,-145) (425,-105) (425,-15) (375,95) (250,145) (-70,145) (-120,60) (-290,10) (-420,-10)                                                                   |
| Runway    | (-350,-85) to (350,-85), 23 wide. Grass strip (-395,-22) to (-15,-125), 30 wide, crosses it                                                                                           |
| Taxiways  | (350,-85) (350,-38) (-70,-38) (-120,-85); (130,-85) (130,-38). Turn pad, radius 20, at (-350,-85)                                                                                     |
| Taxilane  | (60,-38) (60,0) (290,0) (290,-38)                                                                                                                                                     |
| Apron     | (-55,-15) (330,-15) (330,38) (240,62) (-55,40)                                                                                                                                        |
| Planes    | Small, nose inland, every 14 m: y 27, x -40 to 44; y 24, x 150 to 234                                                                                                                 |
| Buildings | Terminal rect (-5,58) 54 x 16 @4; tower (-45,62) 9 x 9; hangars (75,72) and (115,76) 30 x 26 @4, (265,78) 44 x 34 @-22, (318,52) 34 x 30 @-22; row of plane boxes (185,80) 78 x 11 @4 |
| Landside  | Car park rect (4,115) 80 x 34. Road (70,145) (70,100) (45,88) (-50,84) (-62,100) (-62,145)                                                                                            |
| Fuel      | 2 tanks, radius 5: (-95,30) (-95,44). Windsock in a white ring at (-150,-40)                                                                                                          |

### 2. Town strip

One runway, a curved terminal, a thin ground with a belly. L 1,250 (k 0.95 to 1.25; below that the short version, 0.76 to 0.95). 1,510 x 535 m, 59 ha. **G 120**: terminal, hall, stands, tower, garage, car parks, road.

| Part      | Plan                                                                                                                                                                      |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Outline   | (-755,-255) (-715,-300) (690,-300) (755,-265) (755,-160) (680,-90) (575,-20) (455,70) (430,200) (400,235) (-120,235) (-160,150) (-330,60) (-560,0) (-700,-75) (-755,-150) |
| Runway    | (-625,-215) to (625,-215)                                                                                                                                                 |
| Taxiways  | (625,-215) (625,-125) (-380,-125) (-460,-142) (-625,-142) (-625,-215); fast exits (-140,-215) to (-296,-125) and (190,-215) to (346,-125); square (20,-215) (20,-125)     |
| Taxilanes | (-20,-125) (-90,-100) (-190,-40) (-250,-70) (-250,-125); (260,-125) (330,-100) (430,-45) (490,-75) (490,-125)                                                             |
| Apron     | (-30,-100) (270,-100) (400,-72) (530,-70) (530,-30) (400,45) (366,12) (240,-40) (0,-40) (-126,12) (-150,40) (-240,20) (-290,-25) (-560,-75) (-560,-112) (-150,-100)       |
| Terminal  | Part of a ring round (120,535), radius 556 to 580, from -25° to 25° (0 = towards the sea). Hall rect (120,3) 150 x 44                                                     |
| Stands    | 11, at a = -22.75 to 22.75 in steps of 4.55°: x = 120 + 606 sin a, y = 535 - 606 cos a, nose at 90 + a                                                                    |
| Buildings | Tower (-50,45) 16 x 16; fire station (-215,15) 40 x 22 @24; hangars 56 x 50 @12 at (-310,0) (-376,-14) (-442,-28) (-508,-42); cargo (480,0) 90 x 34 @-36                  |
| Landside  | Road (262,235) (262,62) (225,38) (15,38) (-12,62) (-12,235). Garage (60,120) 84 x 60. Car parks (190,125) 108 x 96, (320,175) 100 x 64                                    |
| Fuel      | 3 tanks, radius 11: (-150,75) (-122,90) (-108,120)                                                                                                                        |
| **Short** | At k 0.76 L is 950, 45 ha. Ring -16° to 16°, hall 110 x 44, 7 stands (a -13.65 to 13.65), hangars only at (-330,-4) and (-420,-23), no cargo, only the first car park     |

### 3. Crossed runways

An X with a Y pier in the wide corner. L 1,250 (k 0.9 to 1.4; below 0.97 leave out the second and fourth hangar). 1,490 x 920 m, 89 ha. **G -104**: stem, arms, hall, stands, tower, garage, first car park, road, taxilanes 1 to 3.

| Part      | Plan                                                                                                                                                                                                                                                                                   |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Outline   | (-745,-290) (-330,-290) (-235,-440) (-70,-450) (40,-340) (110,-290) (700,-290) (745,-260) (745,-150) (700,-70) (650,50) (470,95) (330,150) (290,330) (230,430) (-90,430) (-250,380) (-450,400) (-560,470) (-690,460) (-745,385) (-735,300) (-560,40) (-520,-60) (-690,-90) (-745,-130) |
| Runways   | (-625,-220) to (625,-220), 45 wide; (-147,-367) to (-663,370), 40 wide. They cross at (-250,-220) at 55°                                                                                                                                                                               |
| Taxiways  | (625,-220) (625,-130) (-203,-130) (-589,422) (-663,370); (-203,-130) (-625,-130) (-625,-220); (20,-130) (20,-290) (-60,-345) (-147,-367); fast exits (150,-220) to (-6,-130), (250,-220) to (406,-130), (-439,50) to (-455,230)                                                        |
| Taxilanes | 1: (-203,-130) (-147,-22). 2: (-396,146) (-154,144). 3: (115,-130) (115,67) (-8,67). 4: (330,-130) (330,-85) (590,-85) (590,-130)                                                                                                                                                      |
| Aprons    | (-290,15) (-190,-100) (140,-100) (145,80) (50,135) (-60,190) (-130,235) (-230,215) (-400,170); (310,-100) (620,-100) (605,0) (460,25) (310,25); (-560,372) (-420,172) (-385,200) (-385,330) (-470,378)                                                                                 |
| Terminal  | Piers from (-104,61) to (-224,61), to (-35,-38) and to (-49,167). Hall rect (-39,185) 170 x 42 @-27.5                                                                                                                                                                                  |
| Stands    | 14: (-153,24,90) (-200,24,90) (-153,98,-90) (-200,98,-90) (-250,61,0) (-45,42,-145) (-18,3,-145) (-106,-1,35) (-79,-39,35) (-20,-59,125) (-114,121,-27) (-92,163,-27) (-48,87,153) (-27,129,153)                                                                                       |
| Buildings | Tower (-141,232) 16 x 16; hangars 62 x 54 at (350,10) @0, (424,6) @-8, (497,-2) @-14, (570,-16) @-20; cargo (-395,300) 110 x 36 @-55; fire station (230,-70) 40 x 22                                                                                                                   |
| Landside  | Road (130,430) (126,330) (154,293) (99,186) (62,174) (-107,261) (-102,290) (-46,397) (-40,430). Garage (-33,306) 80 x 60 @-27.5. Car parks (60,257) 100 x 100 @-27.5, (235,200) 90 x 80 @-20                                                                                           |
| Fuel      | 3 tanks, radius 11: (-280,330) (-252,342) (-224,354)                                                                                                                                                                                                                                   |

### 4. Runway in the sea

A strip of new land with two taxiway bridges, and three fingers on the shore. L 1,250 (k 0.9 to 2). 1,450 x 740 m, 71 ha. Needs 235 m of open water in front of the coast. **G 10**: hall, fingers, stands, tower, garage, first car park, road, taxilanes.

| Part      | Plan                                                                                                                                                                                                  |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Outline   | (-520,-90) (-470,-165) (-330,-180) (-60,-168) (210,-182) (560,-170) (620,-110) (600,20) (520,90) (430,150) (400,290) (340,335) (-250,335) (-330,230) (-440,160) (-520,40)                             |
| New land  | (-725,-375) (-690,-405) (690,-405) (725,-375) (725,-285) (690,-255) (-690,-255) (-725,-285), with a bank of rocks                                                                                     |
| Bridges   | (-590,-260) (-540,-260) (-425,-160) (-495,-140); (265,-260) (345,-260) (455,-165) (375,-165). Each also carries a service road                                                                        |
| Runway    | (-625,-330) to (625,-330). Turn pad, radius 35, at (625,-330)                                                                                                                                         |
| Taxiways  | (-625,-330) (-565,-270) (-460,-140) (470,-140) (555,-100) (555,-40), radius 60; (215,-330) to (415,-140); (-565,-270) (-500,-330)                                                                     |
| Taxilanes | (-95,-140) (-83,60); (115,-140) (103,60); (-330,-140) (-275,40); (345,-140) (295,40)                                                                                                                  |
| Apron     | (-420,-112) (580,-112) (580,-20) (440,60) (300,105) (-285,105) (-430,40)                                                                                                                              |
| Terminal  | Hall rect (10,125) 470 x 40. Fingers (-165,105) to (-195,-35), (10,105) to (10,-35), (185,105) to (215,-35)                                                                                           |
| Stands    | 15: (-137,60,168) (-147,13,168) (-209,76,-12) (-219,29,-12) (-200,-60,78) (47,67,180) (47,19,180) (-27,67,0) (-27,19,0) (10,-61,90) (229,76,-168) (239,29,-168) (157,60,12) (167,13,12) (220,-60,102) |
| Buildings | Tower (-262,135) 16 x 16; hangars 62 x 54 @28 at (-380,60) (-440,20); cargo (475,60) 110 x 36 @-38; fire station (-465,-70) 40 x 22 @70                                                               |
| Landside  | Road (200,335) (200,180) (170,160) (-150,160) (-180,180) (-180,335). Garage (-55,235) 110 x 70. Car parks (95,235) 130 x 100, (320,215) 90 x 110                                                      |
| Fuel      | 3 tanks, radius 11: (-260,200) (-235,215) (-262,228)                                                                                                                                                  |

### 5. Big hub

Two shifted runways, a horseshoe with the road inside, and an X satellite. L 1,550 (k 1 to 1.3). 1,990 x 1,020 m, 163 ha. **G 120**: horseshoe, its stands, tower, garages, station, hotel, first car park. **G -495**: satellite, its stands and ring.

| Part      | Plan                                                                                                                                                                                                                                                                                                            |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Outline   | (-880,-410) (-830,-460) (830,-460) (890,-410) (900,-300) (1010,-180) (1090,0) (1110,230) (1110,380) (1060,420) (420,420) (330,540) (-60,560) (-180,420) (-380,400) (-470,250) (-700,180) (-880,60)                                                                                                              |
| Runways   | (-775,-370) to (775,-370); (-250,320) to (1000,320)                                                                                                                                                                                                                                                             |
| Taxiways  | (-775,-370) (-775,-280) (775,-280) (775,-370); (-250,320) (-250,230) (1000,230) (1000,320); cross links (-300,-280) (-300,170) (-250,230) and (650,-280) (650,60) (700,120) (700,230), radius 60                                                                                                                |
| Exits     | Fast (-150,-370) to (-306,-280), (150,-370) to (306,-280), (330,320) to (174,230), (560,320) to (716,230). Square (60,-370) (60,-280) and (200,320) (200,410)                                                                                                                                                   |
| Taxilanes | (-300,-236) (650,-236); (-300,185) (690,185); (60,410) (330,410); (-690,-280) (-690,0) (-626,46); (-495,-280) (-495,-216); (-300,-85) (-364,-85). Ring, radius 45: corners (-626,-216) (-364,-216) (-364,46) (-626,46). For k above 1.1 also (-262,-236) (-262,185), with G 120                                 |
| Aprons    | (-320,-260) (670,-260) (670,60) (720,120) (720,210) (-230,210) (-320,150); (-770,-260) (-320,-260) (-320,140) (-580,110) (-720,0) (-770,-120); (-40,395) (345,395) (300,470) (-40,480). Inside the horseshoe it is landside, not apron                                                                          |
| Horseshoe | rect (120,-125) 560 x 30, (120,75) 560 x 30, (-175,-25) 30 x 230. Open to the east                                                                                                                                                                                                                              |
| Stands    | 12 at (x,-166,90) and 12 at (x,116,-90), x = -150 to 378 every 48; 4 at (-216,y,0), y = -97, -49, -1, 47                                                                                                                                                                                                        |
| Satellite | Bars 24 wide: (-560,-150) to (-430,-20) and (-560,-20) to (-430,-150). 12 stands: (-518,-161,135) (-571,-108,-45) (-578,-168,45) (-472,-9,-45) (-419,-62,135) (-412,-2,-135) (-571,-62,45) (-518,-9,-135) (-578,-2,-45) (-419,-108,-135) (-472,-161,45) (-412,-168,135)                                         |
| Buildings | Tower (-120,-25) 18 x 18; hangars 80 x 70 at (-800,-150) @90, (-800,-60) @90, (-735,70) @35, (-655,118) @20; cargo 130 x 44 at (30,505) (180,500); fire stations (790,150) 50 x 26, (740,-180) 40 x 22                                                                                                          |
| Landside  | Road (1080,-20) (900,-65) (440,-88) (-110,-88) (-145,-60) (-145,10) (-110,38) (440,38) (880,-15) (1090,20). **It passes under the taxiway at x 650: a short tunnel.** Garages (0,-25) (110,-25) 90 x 64; station (205,-25) 60 x 30; hotel (290,-25) 60 x 24; car parks (415,-25) 130 x 100, (935,118) 140 x 110 |
| Fuel      | 3 tanks, radius 14: (-455,160) (-420,170) (-385,180)                                                                                                                                                                                                                                                            |

**Four runways** (S of 12 or more, k 1 to 1.65, 2,240 x 1,380 m, 227 ha at k 1). Add:

| Part     | Plan                                                                                                                                                                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Outline  | (-880,-410) (-760,-560) (-700,-680) (780,-680) (840,-600) (890,-410) (900,-300) (1010,-180) (1090,0) (1110,230) (1110,380) (1060,420) (420,420) (330,540) (-60,560) (-180,420) (-250,640) (-370,700) (-470,660) (-1130,110) (-1120,0) (-1050,-70) (-880,-150) |
| Runways  | (-575,-590) to (675,-590), 220 m from the first; (-1040,60) to (-400,597), a V at 40°                                                                                                                                                                         |
| Taxiways | (-575,-590) (-575,-480) (675,-480) (675,-590); (-450,-480) (-450,-280); (500,-480) (500,-280); (-1040,60) (-982,-9) (-342,528) (-400,597); (-580,328) (-540,200) (-540,46)                                                                                    |

**Small extras for any layout (I):** a seaplane dock (1 ha, two floating piers, a hut) on the nearest calm shore; a
helipad row of 3 beside the fire station; a closed old runway used as a car park or taxiway (San Diego did that, V);
a military corner with 4 round-roofed shelters behind its own fence.

## Earlier GTA games, only what is new

| Game            | Finding                                                                                                                                | Mark |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Vice City       | Two unlike passenger terminals and a freight terminal; short-stay parking between them, long-stay by the police                        | V    |
| San Andreas, LS | Terminal with five gates, roads circling under a round building, three jumps, planes always unlocked                                   | V    |
| San Andreas, SF | Two freight ramps: one to the runway, one to the hangars. Car park tunnels come out behind the tower. 10 boats at docks round the edge | V    |
| IV              | Three helipads by the south entrance. The last entrance leads straight onto the tarmac. Own police and fire station                    | V    |
| V               | Taxiways fan out at six points. Jets land and taxi by themselves. A dumpster by the gate works as a jump over the fence (search)       | V    |

Pattern: a service gate, a ramp and a hidden way in, never only the front door.

## What a player does there

| Place                    | Play                                                                        | Mark |
| ------------------------ | --------------------------------------------------------------------------- | ---- |
| Runway                   | The longest straight on the map: top speed, planes landing as moving walls  | I    |
| Trumpets and fast exits  | Wide curves you can drift at full speed. Square corners do not allow that   | I    |
| Under parked planes      | Cars fit under the wing, vans do not. Fuel trucks explode                   | I    |
| Service gate             | Ram the barrier, or follow a truck. 2 or 3 per airport, one near the cargo  | I    |
| Over the fence           | One ramp outside each airport: car park roof, dirt bank or cargo dock       | I    |
| Through the terminal     | On foot past the check, out at a gate and down the jet bridge stairs        | I    |
| Baggage door             | A car-wide door from the loop road through the hall to the apron            | I    |
| Tunnel under the taxiway | Hub: lose a helicopter there. Jump from the taxiway edge onto the road      | I    |
| Taxiway bridges          | Sea layout: two ways on and off the strip, good for a trap or a boat escape | I    |
| Onto a plane             | Stairs truck or garage roof to the wing, then ride along while it taxis     | I    |
| Helicopters              | A row of 3 pads; the police one is the prize. Tower roof as a sniper spot   | I    |
| Heat                     | Starts at the fence, not at the loop road, so taxis and buses work normally | I    |

## What looks fake

1. Only square taxiway corners, and one width everywhere.
2. A rectangle of grass with a straight fence.
3. Two runways of the same length, exactly side by side.
4. A terminal in the exact middle, with all hangars in one straight row.
5. A runway that ends at a fence, road or house: keep 60 m free, better 90.
6. Concrete everywhere, or planes standing on grass at a jet airport.
7. A taxiway that ends in nothing, or a stand no plane can reach.
8. The same airport on every map.

**To change in our code (I):** a test expects exactly two runways; `siteFor` refuses a
depth under 380 m (the airfield needs 290); `cutOut` must take a free outline;
[map.md](../map.md) section 6 asks for two runways and 1.2 to 1.7 km.

**Not found or not sure:** measured holding bay sizes, a published space between fingers, the squeeze
factor other games use, landside of San Diego (the server refused), a source for the player ideas.

## Sources

- Measured: [OpenStreetMap via Overpass](https://overpass-api.de), people, passengers and island areas from [Wikidata](https://query.wikidata.org)
- Rules: [ICAO Annex 14, 2022 with later pages](https://www.bazl.admin.ch/dam/de/sd-web/PzvzqQpFptul/icao_annex_14_aerodromesvolumei-aerodromedesignandoperations.pdf) (runway width, end safety, parallels, taxiways, fast exits, markings), [FAA AC 150/5300-13B](https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC-150-5300-13B-Airport-Design-Chg1-w-errata.pdf) (tables 4-1, 4-2, G-1 to G-12, J-1 to J-8)
- Wikipedia: [San Diego](https://en.wikipedia.org/wiki/San_Diego_International_Airport), [Kansai](https://en.wikipedia.org/wiki/Kansai_International_Airport)
- GTA: [Escobar](https://www.grandtheftwiki.com/Escobar_International_Airport), [Los Santos, San Andreas](https://www.grandtheftwiki.com/Los_Santos_International_Airport_in_GTA_III_Era), [Easter Bay](https://www.grandtheftwiki.com/Easter_Bay_Airport), [Francis, IV](https://www.grandtheftwiki.com/Francis_International_Airport_in_GTA_IV_Era), [Los Santos, V](https://www.grandtheftwiki.com/Los_Santos_International_Airport_in_GTA_V), [ways in, V](https://www.sportskeeda.com/gta/the-airport-gta-5-gta-online-features-secrets)
