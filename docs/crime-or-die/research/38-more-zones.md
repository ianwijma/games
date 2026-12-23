# 38. More zones

Study for feedback row 70. Research date: 2026-12-24. Nothing here is decided or built.

## Recommendation (start here)

1. **Three kinds of new things, not one.** Schools and hospitals become _plots_ (one block each, as malls are now). Row
   houses, flats and old town become _zones_. Nature becomes _one wild part_ of an island with seven kinds in it.
2. **Take the code of pull request 53, do not start again.** It has 29 extra zones, with ground, trees and colours. It has
   only one look per zone, and that is exactly what the owner wants more of.
3. **One number decides who may be neighbours: how dry it is**, 0 (wetland) to 3 (desert). Neighbours differ by 1 at most.
   So a wetland can never touch a desert, and bushland comes in between by itself. Tested on 6,000 made-up islands: no
   mistakes left (M).
4. **Off by default.** `wild-share` starts at 0, so a city stays a city. Each kind has its own switch.
5. **Open land needs fewer and smaller roads.** Dirt tracks instead of avenues, no pavement, no lights.
6. **Trees must be counted per hectare in the wild.** Now they are shared out over the whole map: more countryside took a
   third of the trees out of the forest parks (M).
7. **Something to find about every 400 m**, or it is only empty. Players call the empty hills of GTA V filler [14].
8. **Land is cheap to make.** A map with 60% countryside took half the time of the normal one (M).
9. **More beach is no new zone.** It is a setting we have, plus dunes and six kinds of beach.
10. **Start with schools and hospitals.** Small, on every map, and nothing has to be blended.

**Tags.** V: read on the source or in our files. M: measured or calculated by me. S: search summary only, the page itself
was not opened. K: general knowledge, not looked up. I: my own idea or a starting value. `[n]` is the source list.
Every variant, number per hectare and reason to go there in section 2 is I, unless it says otherwise.

## What we have now

Default city, one seed, all islands together (M).

| Zone           | Land     | Blocks | Zone          | Land     | Blocks |
| -------------- | -------- | ------ | ------------- | -------- | ------ |
| Suburbs        | 7.25 km² | 302    | Rich side     | 1.99 km² | 134    |
| Industry       | 3.41 km² | 71     | Countryside   | 1.97 km² | 19     |
| Parks          | 2.74 km² | 73     | Leisure coast | 1.63 km² | 108    |
| Poor side      | 2.31 km² | 188    | Downtown      | 1.30 km² | 93     |
| Old waterfront | 0.90 km² | 73     | Airport       | 0.69 km² | 1      |

- The three islands have 11.4, 6.5 and 6.0 km² of land inside the roads.
- 88 designs and 20 themes. "Campus" is one of those themes: flats and offices round a library. There is no school.
- 3 hospitals, all downtown, each one box of about 49 × 28 × 20 m with a sign on the roof.
- 11.6 km of sand coast. That is more than any other kind of coast.
- No animals at all: no code or picture for one was found.

## 1. What the earlier work says

Sources: the owner's page "Map making findings" [1], its thread, and the code of pull request 53 [2]. That work was made
for drawn maps and real places. It is not merged.

**Already said by the owner** in that thread:

- "It looks weird to have a park where normally grass is." So grassland is not a park.
- Small villas in the centre of Amsterdam looked wrong. Homes need several kinds.
- "Allow some unzoned areas to allow for some nature to come through." And red sand, as in Australia.
- Asked if generated islands should get the new zones too: **yes, when the pages merge**. That question named the first 12.

| Wanted       | There now                                             | Worked                                            | Did not work, or is missing                                             |
| ------------ | ----------------------------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------- |
| Schools      | Zone `campus`, design `school`, `grounds()`           | The comb shape reads well: three wings and a hall | A whole district of schools and hospitals side by side. No sports field |
| Hospitals    | Zone `campus`, design `hospital`                      | Pale blocks with a green edge                     | One look. No helipad, no ambulance door. Looks like an office           |
| Downtown     | The same as ours then                                 | Loud colours, lit windows                         | Nothing new was made for it                                             |
| Suburbs      | `row-houses`, `apartments`, `old-town`, `city-blocks` | Each is clear from far away by its pattern alone  | Two or three designs per zone, so it repeats                            |
| Countryside  | The same as ours then                                 | Fields and hedges                                 | Our own `farms.ts` is newer and has five styles                         |
| Grassland    | Meadow, 0.08 of the trees of a park                   | Calm, clearly not a park                          | Nothing to see or do                                                    |
| Woodland     | 2.4 times the trees, dark floor                       | Best of all: thick groups with open spots         | No paths, no reason to go in                                            |
| Wetland      | Pools of 7 to 15 m, one per 3,400 m²                  | Wet at one glance                                 | Pools lie evenly, like dots. No creeks, no walkways                     |
| Savannah     | `acacia`, `tuft`, yellow ground                       | Flat crowns make it                               | Trees too close, so it looks like bushland                              |
| Bushland     | `gum`, red and green patches                          | Patches of ground carry the look                  | Close to savannah in colour                                             |
| Sandy desert | Dune lines drawn in the shader                        | The strongest picture, and nearly free to draw    | The dunes are flat. Palms at random, without water                      |
| Red desert   | Red ground, `gum`, `tuft`, red rocks                  | Known at once                                     | The same everywhere                                                     |
| More beach   | No zone for it                                        | -                                                 | -                                                                       |

What I saw in the pictures of that page is my own reading (M for the counts in the code, I for the judgement).

**Lessons to keep** (V):

- New zones go at the end of the list, so old maps stay the same.
- Nature has no pavement and no straight border. One kind runs into the next in loose patches.
- Plants follow the ground they really stand on, not the lot.
- Light and bare rock on slopes do more for height than the lean of the camera.
- Keep trees 3 m plus half a crown from the road, or they hide the cars.
- The dune lines were too busy from far away at first. Check every ground from close by and from high up.
- Look at a picture after every step. Numbers did not show what was ugly.

**Three clashes with our code now** (V):

| Clash             | There                                   | Here                                                 |
| ----------------- | --------------------------------------- | ---------------------------------------------------- |
| Zone number 9     | `old-town`                              | `airport`. So the new ones start at 10               |
| Numbers in `PATH` | 27 to 29 are river, foam, rapids        | 27 to 45 are in use                                  |
| `Terrain`         | Has `zones`, a kind of nature per point | Has only heights, and **is empty on a flat map** (M) |

The limit of 64 designs named on that page is gone here: the drawing code now has room for 256.

## 2. The zones

**How big is a hectare?** 100 × 100 m, a bit more than a football field. A driver sees about 4 hectares at once (M: 150 m
high on a wide screen).

**How many trees make a full roof?** With crowns of 8.5 m about 176 per hectare (M, with the formula of [7]). Our forest
parks have 594 (M). So a wood can look closed with a third of the trees.

### 2.1 Schools (plots, not a zone)

One school per plot, in or next to homes. Real sizes: an English secondary school needs at least 9,000 m² plus 50 m² per
pupil, a primary 2,000 m² plus 11 to 33 m² per pupil [6] (V). For 600 pupils of secondary age that is 3.9 ha (M).
Our plots: **1 to 1.5 ha primary, 2 to 4 ha secondary**. That is one or two normal blocks.

| Part       | What                                                                                                  |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| Know it by | Painted yard with bright shapes, a sports field, a comb or a ring of low wings, school buses in a row |
| Colours    | Brick or pale walls, one bright trim per school. Yard: grey with yellow, blue and red paint           |
| Ground     | `court`, `pitch`, `track`, `rubber`, `lawn`                                                           |
| Plants     | Trees along the fence, 15 per ha. Never on the yard                                                   |
| Roads      | A drop-off loop 6 m wide, with one way in and one out. Zebra in front                                 |
| Buildings  | 1 to 3 floors, wings 12 to 16 m deep, sports hall 20 × 35 m, sheds                                    |
| By day     | Pupils at 8:00 and 15:00, breaks at 10:30 and 12:30, a teacher, a caretaker, parents in cars          |
| By night   | A guard with a torch, teenagers on the court. Weekend: football                                       |

| Small thing      | Size       | Per school | Small thing      | Size     | Per school |
| ---------------- | ---------- | ---------- | ---------------- | -------- | ---------- |
| Bike racks       | 6 × 2 m    | 4 to 10    | Painted games    | 3 to 8 m | 3 to 6     |
| School bus       | 11 × 2.5 m | 0 to 4     | Climbing frame   | 6 × 6 m  | 1 to 2     |
| Benches, tables  | 2 m        | 8 to 15    | Flagpole         | 8 m high | 1          |
| Fence with gates | 1.8 m high | All round  | Vegetable garden | 8 × 10 m | 0 to 1     |

| Variant              | Shape from above                                                      | Where               |
| -------------------- | --------------------------------------------------------------------- | ------------------- |
| Old brick school     | A closed U round a yard, steep roof, small tower with a clock         | Old town, poor side |
| Comb school          | One long hall with 3 or 4 wings, hall at the end (the design we have) | Suburbs             |
| Ring school          | A round or eight-sided ring with a garden in it                       | Suburbs, rich side  |
| American high school | Big flat box, stadium with track, sea of parked cars, yellow buses    | Suburbs, big plot   |
| City school          | Five floors, playground **on the roof** behind a high fence           | Downtown, flats     |
| Private college      | Halls round a square lawn, chapel, tennis courts, a long drive        | Rich side           |
| Village school       | One building of 25 × 12 m, one tree, one swing                        | Countryside         |

**Reasons to go**: stadium and track to race on, a roof yard to jump off, a row of buses to steal, a quiet place at night.
**Rule to decide**: no children who can be hit. See question 3.
**Reuse**: `school` and `grounds()` from pull request 53, `sports.ts`, `playset`, `goal`, `scoreboard`, `stand`, `citybus`
in yellow, `malls.ts` for choosing the block.

### 2.2 Better hospitals (plots, not a zone)

Known facts: ambulances and visitors have doors of their own [8] (S). A landing pad at an American hospital is at least
12.2 m wide [9] (S). Site figures differ a lot: 125 to 400 m² per bed [10] (S, weak). Our plots: **1.5 to 4 ha**, or one block downtown.

| Part       | What                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------ |
| Know it by | Helipad with a ring and a big H, 15 to 20 m wide. A red cross-roof over the ambulance bay. Pale roofs with many machines |
| Colours    | White and pale green, one red accent for emergency, blue signs for visitors                                              |
| Ground     | `lot`, `plaza`, a red lane on the asphalt that leads to the emergency door                                               |
| Plants     | A healing garden with a pond, 20 trees per ha                                                                            |
| Roads      | Two gates: one for ambulances, one for visitors. A loop round the whole building, 7 m wide                               |
| Buildings  | Low base 60 × 45 m, one or two bed towers of 8 to 12 floors, bridges between them, a car park building                   |
| By day     | Visitors with flowers, patients in gowns, wheelchairs, nurses, a queue of taxis, a helicopter                            |
| By night   | Emergency stays bright and busy. The rest is dark. Smokers at the door                                                   |

| Small thing    | Size       | Per hospital | Small thing          | Size     | Per hospital |
| -------------- | ---------- | ------------ | -------------------- | -------- | ------------ |
| Ambulance bays | 4 × 8 m    | 4 to 8       | Oxygen tank          | 3 m wide | 1 to 2       |
| Helipad        | 15 to 20 m | 1            | Benches in garden    | 2 m      | 6 to 12      |
| Drop-off roof  | 18 × 10 m  | 2            | Food cart            | 3 m      | 1 to 2       |
| Steam pipes    | 1 m wide   | 6 to 12      | Lit sign at the road | 3 m high | 2 to 4       |

| Variant             | Shape from above                                              | Where                      |
| ------------------- | ------------------------------------------------------------- | -------------------------- |
| City tower hospital | Wide base, two towers, helipad on the highest                 | Downtown                   |
| Cross hospital      | Four wings from one middle. From above it is its own sign     | Between centre and suburbs |
| Pavilion hospital   | Eight old brick wings in a garden, joined by glass walks      | Old town, waterfront       |
| Campus hospital     | Many blocks with bridges, own streets, helipad on the ground  | Suburbs, big plot          |
| Private clinic      | White curves, pool, palms, few cars but dear ones             | Rich side                  |
| Children's hospital | Coloured roof parts, playground, a painted animal on the roof | Suburbs                    |
| Field clinic        | One low house, one ambulance, grass helipad                   | Countryside and wild land  |

**Reasons to go**: the place where you wake up again, an ambulance or helicopter to steal, and a ramp off the car park.
**Reuse**: `helipad`, `heli`, `ambulance`, `markhospital`, `parking-garage`, and `rescue.ts`: the ambulance can then start
at a real hospital when one is near. `places.ts` now gives a job to a building that is already there. It should first look for a plot.

### 2.3 Better downtown

The zone stays. What it misses is places you remember. So: more themes, and a landmark block in each.

| Part       | What                                                                                           |
| ---------- | ---------------------------------------------------------------------------------------------- |
| Know it by | Every district its own **roof colour, street floor and light**, not only other towers          |
| Colours    | Two loud colours per theme, never those of the theme beside it                                 |
| Ground     | Paving with patterns: waves, checks, rays round a fountain. Now it is one `plaza` colour       |
| Plants     | Trees in pots, roof gardens, palms on a boulevard. 10 to 25 per ha                             |
| Roads      | One street without cars per district, one square of at least 60 × 60 m, bridges between towers |
| Buildings  | One very high tower that stands alone, twins with a bridge, round and triangle shapes          |
| By day     | Office crowd, street artists, tourists with cameras, window cleaners on a lift                 |
| By night   | Moving signs, beams of light, queues at clubs, steam from the street                           |

| Small thing  | Size      | Per ha | Small thing    | Size          | Per ha   |
| ------------ | --------- | ------ | -------------- | ------------- | -------- |
| Big screens  | 8 × 14 m  | 0 to 2 | Street artists | A ring of 5 m | 0.3      |
| Steam vents  | 1.5 m     | 1 to 2 | Food carts     | 3 m           | 0.5 to 1 |
| Roof lights  | A beam    | 0.2    | Queue ropes    | 6 m           | 0.3      |
| Statues, art | 4 to 10 m | 0.2    | Glass lifts    | 3 m           | 0.2      |

| Variant (theme) | What makes it                                                     | Landmark                             |
| --------------- | ----------------------------------------------------------------- | ------------------------------------ |
| Screen Square   | Screens on every wall, a crossing where all walk at once          | A tower that is one screen           |
| Lantern Town    | Narrow streets, red gates, lamps on lines across, food everywhere | A gate over the street               |
| Glass Gardens   | White towers full of plants, bridges high up                      | A ring-shaped tower with trees in it |
| Old Exchange    | Stone, columns, dark green roofs, black cabs                      | A dome with a gold top               |
| Stage Row       | Theatres with lit fronts, red carpet, limousines                  | A round hall with a shell roof       |
| Tech Yard       | Low glass blobs, scooters, an egg-shaped office                   | A giant ball                         |
| High Deck       | Streets on two levels, walkways over the road, a viaduct          | A tower with a hole in it            |

**Reasons to go**: a high ramp between two roofs, the vault under the old bank, the busiest pockets, a show at a fixed hour.
**Reuse**: `THEMES`, `designs.ts`, `roofsigns.ts`, `landmarks.ts`. `Money Row` and `Night Mile` stay.
**Risk**: names and shapes must be our own. No copy of a real square or tower.

### 2.4 Their suburbs (new zones)

Blocks differ so much in size that each needs numbers of its own. These come from pull request 53 (V).

| Zone          | Block     | Lot     | Floors  | Built | Know it by                                         |
| ------------- | --------- | ------- | ------- | ----- | -------------------------------------------------- |
| `row-houses`  | 70 × 170  | 40 × 30 | 2 to 3  | 42%   | Long thin roofs in stripes, narrow gardens between |
| `apartments`  | 130 × 200 | 80 × 60 | 4 to 10 | 34%   | Slabs loose on grass, long shadows                 |
| `old-town`    | 60 × 140  | 30 × 26 | 3 to 5  | 74%   | A carpet of small steep roofs, all a bit different |
| `city-blocks` | 100 × 120 | 30 × 42 | 4 to 7  | 78%   | Closed blocks, each with a green court             |
| `suburbs`     | 112 × 230 | 40 × 52 | 1 to 2  | 26%   | Loose houses, pools, driveways. We have this       |

| Part          | What                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| Colours       | Rows: red and brown roofs. Flats: grey with one bright balcony colour. Old town: orange, brown, slate  |
| Plants        | Rows: a hedge and one tree per garden. Flats: 40 trees per ha. Old town: only in courts and on squares |
| Roads         | Rows: straight and narrow. Loose houses: bends, loops and dead ends                                    |
| By day        | Post, dog walkers, a school run, washing on the line, an ice cream van                                 |
| By night      | Blue light of televisions, a party in one garden in 40, cats, one police car                           |
| Small, per ha | Bins 20, sheds 10, bikes 15, trampolines 2, garden tables 10, cars 25                                  |

Known street plans of suburbs run from a plain grid, to bent lines, to loops with dead ends [11] (S). We only make grids.

| Variant           | Zone         | What is different                                   |
| ----------------- | ------------ | --------------------------------------------------- |
| Brick terraces    | `row-houses` | Back alleys, chimneys, a pub on the corner          |
| Garden rows       | `row-houses` | Curved rows round a green                           |
| New canal rows    | `row-houses` | White cubes with a strip of water and jetties       |
| Painted ladies    | `row-houses` | Every house another pastel colour, on a hill        |
| Slabs in the park | `apartments` | All in one direction, garages in rows               |
| Tower ring        | `apartments` | Six round towers round a playground                 |
| Terraced flats    | `apartments` | Steps with gardens on every step                    |
| Lollipops         | `suburbs`    | Dead ends with a round end of 24 m, houses round it |
| Pool grid         | `suburbs`    | Every garden a pool, palms, flat roofs              |
| Trailer park      | `suburbs`    | Homes of 4 × 15 m at an angle, gravel, awnings      |
| Lake homes        | `suburbs`    | Round a pond, each with a jetty                     |

**Reasons to go**: garages to open, garden sheds, washing to change your clothes, chases over fences and through alleys.
**Reuse**: `rowGardens()`, `commonGreen()`, `innerCourt()` and 12 designs from pull request 53. The dead ends are new work in `streets.ts`.

### 2.5 Countryside (we have this, make it richer)

`farms.ts` has five styles already: `open`, `hedges`, `strips`, `fruit`, `small`. In Ireland hedges and walls take about
5% of the land [12] (V). Round watered fields are normally 800 m wide [13] (S). Ours are 300 m at most.

| Part       | What                                                                                                |
| ---------- | --------------------------------------------------------------------------------------------------- |
| Know it by | Rectangles in many colours with rows in them                                                        |
| Colours    | Wheat yellow, fresh green, plough brown, rapeseed, tulips. All in `PATH` already                    |
| Plants     | 3 trees per ha in the fields now (M). Hedges and rows of trees along them                           |
| Animals    | Cows 2 per ha and sheep 8 per ha, only in a `pasture`. Chickens and a dog in the yard               |
| Roads      | Country road 7 m without pavement, dirt track 4.6 m (we have), a farm road with grass in the middle |
| Buildings  | Farmhouse, barn, silo, greenhouse. New: milking shed, windpump, farm shop at the road               |
| By day     | Farmers, tractors, a hiker, a cattle truck                                                          |
| By night   | One lamp per yard, a tractor with lights at harvest, foxes                                          |

| Small thing  | Size  | Per ha  | Small thing    | Size  | Per ha |
| ------------ | ----- | ------- | -------------- | ----- | ------ |
| Bales        | 1.5 m | 0 to 25 | Scarecrow      | 1 m   | 0.1    |
| Water trough | 3 m   | 0.3     | Beehives       | 0.6 m | 0.5    |
| Field gate   | 5 m   | 0.5     | Sign with eggs | 1 m   | 0.02   |

| Variant       | What is different                                                         |
| ------------- | ------------------------------------------------------------------------- |
| Hedge country | Small green fields, sunken lanes, hardly any view                         |
| Big grain     | Fields of 200 m and more, silos, round watered fields                     |
| Flower strips | Bands of tulips and lavender, ditches                                     |
| Wine hills    | Rows on a slope, a big house on top                                       |
| Dairy land    | Grass, cows, long barns                                                   |
| Village green | 10 to 20 houses, church, pub, pond, shop. A place to rest on a long drive |
| Ranch         | One huge fence, red barn, horses. This one may touch savannah or bushland |

**Reasons to go**: a maze in the maize, tractors, a barn with an old car in it, a crop duster on a grass strip, a village to rob.

### 2.6 Grassland

| Part       | What                                                                              |
| ---------- | --------------------------------------------------------------------------------- |
| Know it by | Wide, light green, the wind runs over it in waves. Hardly a tree                  |
| Colours    | `meadow` with pale and dark patches of 30 to 100 m, dots of flowers               |
| Plants     | Trees 2, bushes 8, flower patches 3, high grass 20 per ha                         |
| Animals    | Horses in groups of 5 to 12, rabbits, a bird of prey that circles with its shadow |
| Roads      | Two worn wheel lines, not a surface. You drive everywhere                         |
| Buildings  | One per 40 ha: a shed, a mast, a windmill                                         |
| By day     | Hikers, kites, a balloon that lands                                               |
| By night   | Tents with a fire, fireflies, an illegal race                                     |

Small things per 10 ha: round bales 0 to 8, fence posts in a line, a lone oak 1, a stone wall of 60 m, a fallen kite.

| Variant        | What is different                                                    |
| -------------- | -------------------------------------------------------------------- |
| Flower meadow  | Bands of red, white and blue                                         |
| Tall prairie   | High yellow grass that parts behind a car and stays flat for a while |
| Sheep downs    | Short grass, white stones, sheep, chalk figure on a slope            |
| Heath          | Purple, with sandy paths                                             |
| Festival field | Stage, tents, cars in rows, mud. One per map                         |
| Wind farm      | Big white turbines with turning shadows, gravel roads                |

**Reasons to go**: the best place to go fast and jump, the race, the festival, a balloon.
**Reuse**: `PARK_SURFACE.walking`, `windmill`, `tent`, `fire`, `farms.ts` for bales.

### 2.7 Woodland

| Part       | What                                                                                                  |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| Know it by | Crowns against each other, with holes in it where the light falls                                     |
| Colours    | `wood`, `needles`, floor dark brown-green. One autumn wood in orange                                  |
| Plants     | 130 to 170 trees per ha in the thick parts, 0 in the clearings, bushes 60 along the edge              |
| Animals    | Deer in groups of 3 to 6 at the edge, a wild pig, birds that fly up when you shoot                    |
| Roads      | Track of 4.5 m with wider spots to pass. Walking path 1.5 m. A straight fire lane of 12 m every 400 m |
| Buildings  | Cabin, lodge, sawmill, lookout tower. One per 25 ha                                                   |
| By day     | Hikers, mountain bikers, loggers with a truck                                                         |
| By night   | Very dark. Campfires, one lit cabin, eyes in your headlights                                          |

Small things per ha: logs 4, stumps 5, boulders 2, ferns 40, mushrooms 3. Log piles of 8 × 3 m along the track, 1 per 5 ha.

| Variant     | What is different                                |
| ----------- | ------------------------------------------------ |
| Oak wood    | Big round crowns of 12 m, open floor, 80 per ha  |
| Pine wood   | Dark stars in straight rows, needles, very thick |
| Birch wood  | Light, white trunks, yellow leaves               |
| Autumn wood | Red, orange, yellow, with leaves on the road     |
| Logged wood | Bare squares with stumps, machines, stacks       |
| Burnt wood  | Black trunks, grey floor, first green            |
| Lake wood   | A lake of 1 to 3 ha, jetty, boats, summer camp   |

**Reasons to go**: the best place to lose the police, because they cannot see you under the crowns. A hidden garage, a hunting shop, a bike track with jumps.
**Reuse**: `parks.ts` forest, `cabin`, `boulder`, `wildLot()`, `gum`, `pine` from pull request 53. Under the crowns the
trees near you must fade, as roofs do.

### 2.8 Wetland

The islands of trees in the Everglades have the shape of a drop that points along the water, and are 0.01 to 70 ha big [5] (V).
So the shape of water has a direction. That makes it look real, and dots do not.

| Part       | What                                                                                   |
| ---------- | -------------------------------------------------------------------------------------- |
| Know it by | Winding dark water with long drops of land, all in one direction                       |
| Colours    | `reeds`, `mud`, dark water, light green water plants                                   |
| Plants     | Reeds along every shore, trees only on the drops (60 per ha there, 5 over all), lilies |
| Animals    | Herons, ducks, frogs you hear, crocodiles or beavers, depending on the kind            |
| Roads      | One raised road on a dam of 9 m wide with bridges. Boardwalks 2 m. No tracks           |
| Buildings  | Houses on poles, boat sheds, a pump house, a watch tower for birds. One per 30 ha      |
| By day     | Bird watchers, fishers, an airboat                                                     |
| By night   | Fog, lamps on boats, a smuggler                                                        |

Small things per ha: reed groups 25, lily fields 4, dead trees 2, poles 3, rowing boats 0.2. Water covers 35 to 50%.

| Variant        | What is different                                      |
| -------------- | ------------------------------------------------------ |
| Drop marsh     | Long drops of trees in open reeds                      |
| Salt marsh     | Behind the sea, creeks like branches, no trees         |
| Reed lake      | One big lake with a wide reed edge                     |
| Swamp forest   | Trees in black water, moss, wooden houses              |
| Mangrove coast | Only at the sea. Zone `mangrove` of pull request 53    |
| Peat bog       | Brown, straight ditches, stacks of peat, small rails   |
| Flooded meadow | Grass with a thin layer of water you can drive through |

**Reasons to go**: boats, a hidden drug kitchen on poles, chases over narrow boardwalks, a car that sank with a bag in it.
**Reuse**: `SHORE.marsh`, `PATH.water`, `planks`, `boat`, `rivers.ts`. The boats of `rounds.ts` need open water of enough width.

### 2.9 Savannah

Between 10 and 30% of the ground under crowns counts as savannah in one list of definitions [15] (S). With crowns of 10 m
that is 13 to 38 trees per ha (M). Pull request 53 looks fuller than that. Low round termite hills of 10 to 20 m wide lie
quite evenly over some of Kenya, 20 to 120 m apart, about 1.7 per ha [4] (V, last number M).

| Part       | What                                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------------------- |
| Know it by | Yellow, with flat crowns that stand alone, each with a round shadow. Animal paths that meet at water |
| Colours    | `savanna`, straw yellow, red-brown paths, fresh green round water and termite hills                  |
| Plants     | `acacia` 13 to 20, bushes 10, `tuft` 80 per ha                                                       |
| Animals    | Herds of 20 to 60 that walk slowly, a few giraffes, elephants in a line. One herd per 50 ha          |
| Roads      | Red dirt road of 7 m. Jeep tracks as two lines                                                       |
| Buildings  | Safari lodge with round roofs, ranger post, fence with a gate. One per 60 ha                         |
| By day     | Jeeps with tourists round one tree, rangers                                                          |
| By night   | Fires at the lodge, poachers, animals at the water                                                   |

| Variant         | What is different                                                  |
| --------------- | ------------------------------------------------------------------ |
| Flat-tree plain | The one everybody knows                                            |
| Termite field   | A pattern of green discs                                           |
| Rock hills      | Round boulders of 5 to 20 m on a heap, a lion on top               |
| Baobab land     | Few, very fat trees of 15 m                                        |
| After the fire  | Black, with a green shine and smoke at one edge                    |
| River strip     | A thick green ribbon along a dry river bed                         |
| Safari park     | Fences, gates, striped jeeps, a visitor centre. Fits a city island |

**Reasons to go**: steal a safari jeep, photo of an animal, poachers with a truck full of money, a lodge with rich guests.
**Reuse**: `acacia`, `tuft`, `boulder`. The herd is new.

### 2.10 Bushland

The dry link between green and desert. It needs a strong look of its own, because it will be on most maps with a desert.

| Part       | What                                                                                               |
| ---------- | -------------------------------------------------------------------------------------------------- |
| Know it by | Spots: grey-green bushes on orange earth, about half and half                                      |
| Colours    | `scrub`, orange-brown, olive, silver-green, white trunks                                           |
| Plants     | `gum` 30 to 40, bushes 200, `tuft` 80 per ha                                                       |
| Animals    | Kangaroos or goats in groups of 4 to 10, snakes, a flock of white birds                            |
| Roads      | Unpaved road of 8 to 12 m, as real outback roads [3] (S). Side tracks of 4 m that end at something |
| Buildings  | Roadhouse, tin shed, water tank, caravan. One per 40 ha                                            |
| By day     | Campers, a road train, a farmer on a quad bike                                                     |
| By night   | Car lights from far away, a lit roadhouse, a fire                                                  |

| Variant        | What is different                                             |
| -------------- | ------------------------------------------------------------- |
| Gum bush       | Open, white trunks, bark on the ground                        |
| Thorn scrub    | Low and thick, you can only follow the paths                  |
| Cactus country | Big cacti, yellow stones, a motel with neon                   |
| Olive scrub    | Grey olives, stone walls, goats, white houses                 |
| Red gravel     | Few bushes, stones, dry creeks. Best next to red desert       |
| Old gold field | Holes of 3 m, heaps, a wooden tower, a ghost town of 8 houses |

**Reasons to go**: the roadhouse for fuel and food, gold holes to hide things in, wrecks with parts, rally road.
**Reuse**: `roadhouse`, `gas-station`, `tank`, `wreck`, `oxbow`, `gum`.

### 2.11 Sandy desert

Crescent dunes are 1 to 30 m high and 10 to 300 m wide [16] (S). Long dunes can lie 1.5 to 2.5 km apart, too far for us [17] (V).

| Part       | What                                                                                                                        |
| ---------- | --------------------------------------------------------------------------------------------------------------------------- |
| Know it by | Long bent lines, one side light and one side dark. No green, except one bright spot at water                                |
| Colours    | `dunes`, gold to pale cream, long blue-brown shadows in the evening                                                         |
| Plants     | None on the dunes. `tuft` 2 per ha in the low parts. Palms **only** round water, 80 per ha there                            |
| Animals    | Camels in a line of 6 to 15, a fox at night                                                                                 |
| Roads      | One asphalt road with sand blown over it for 5 to 20 m now and then. Poles beside it every 50 m. No tracks: wind takes them |
| Buildings  | Oasis village, fort, camp with black tents, oil pump. One per 60 ha                                                         |
| By day     | Few people. Buggies, a caravan, shimmering air                                                                              |
| By night   | Cold blue light, stars in the pools, lamps in tents                                                                         |

| Variant     | What is different                                              |
| ----------- | -------------------------------------------------------------- |
| Long dunes  | Straight waves, 120 m apart (as drawn now)                     |
| Crescents   | Loose half moons of 60 to 150 m on flat hard ground            |
| Star dunes  | A few big heaps with three to five arms                        |
| Oasis       | Blue water, palms, green gardens, mud houses (`medina`)        |
| Salt flat   | White and flat. The fastest place of the map. Zone `salt-flat` |
| Buried city | Walls and columns that stick out of the sand                   |
| Oil field   | Pumps that nod, pipes, flames at night                         |

**Reasons to go**: a buggy to jump over dunes, speed record on the salt, a buried plane, treasure under a palm.
**Reuse**: the dune shader of pull request 53. Real height comes from `terrain.ts`, whose points lie 24 m apart, so only
dunes of 100 m and wider can be really high.

### 2.12 Red desert

The red comes from iron in the sand [18] (S). Dunes of the Simpson Desert are up to 40 m high and lie 100 m to 1.5 km apart [18] (S).

| Part       | What                                                                             |
| ---------- | -------------------------------------------------------------------------------- |
| Know it by | Deep red with pale dots, one straight road, one big rock                         |
| Colours    | `redsand`, rust, purple shadow, pale yellow `tuft`, white trunks                 |
| Plants     | `gum` 2 to 4 along dry creeks, `tuft` 150, some as rings of 2 m                  |
| Animals    | Red kangaroos, wild camels, big birds that run along with your car               |
| Roads      | A straight road for 1 km or more, red dirt tracks, a gate in a fence without end |
| Buildings  | Cattle station, roadhouse, mine, a dish that listens to space. One per 80 ha     |
| By day     | A road train with three trailers, a tourist bus at the rock                      |
| By night   | More stars than anywhere, one light far away                                     |

| Variant         | What is different                                              |
| --------------- | -------------------------------------------------------------- |
| Red dunes       | Low long ridges with green lines between them                  |
| Big rock        | One smooth rock of 300 to 500 m. Our own shape, not a real one |
| Table hills     | Flat tops with steps in red and white, a canyon road           |
| Dry lake        | A pale plate with cracks and old tyre marks                    |
| Mine town       | Pits, white heaps, houses under the ground                     |
| Cattle station  | House, sheds, yards, grass airstrip, trucks                    |
| Film ghost town | Wooden street with only fronts, a saloon                       |

**Reasons to go**: a chase with a road train, a canyon to jump, a mine to rob, an airstrip for smugglers.
**Reuse**: `quarry`, `wreck`, `radiomast`, `telescope`, `airfield`, `roadhouse`, `goliard` with more trailers.

### 2.13 More beach

Beach is not a zone here. It is a stretch of coast with a width (`coast.ts`). Research 19 already has real sizes. Missing there: dunes.

| Part       | What                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------- |
| Know it by | Pale sand, white line of foam, coloured dots                                                |
| Ground     | Wet sand 5 to 15 m, dry sand, then a **dune strip of 20 to 60 m** with grass, then the road |
| Plants     | Beach grass 60 per ha of dune, palms 20 per ha on a warm island                             |
| Animals    | Gulls that fly up, crabs, a seal                                                            |
| Roads      | Wooden paths 2 m through the dunes, one car ramp per kilometre, hard wet sand to drive on   |
| By day     | Swimmers, ball games, lifeguards, ice cream                                                 |
| By night   | Fires, music, lovers, a smuggler's boat                                                     |

Small things per 100 m of beach: towels 15, parasols 8, balls 1, sand castles 2, boats 1. A lifeguard tower per 300 m.

| Variant      | Width        | What is different                                    |
| ------------ | ------------ | ---------------------------------------------------- |
| Town beach   | 60 to 120 m  | Boulevard, clubs, volleyball (we have it)            |
| Dune beach   | 40 to 80 m   | Wild dunes, no houses, old bunkers                   |
| Surf beach   | 50 to 100 m  | Big waves, vans, boards                              |
| Hidden cove  | 15 to 40 m   | Between rocks, only a stair or a boat gets you there |
| Pebble beach | 15 to 30 m   | Grey stones, coloured cabins                         |
| Resort beach | 50 m         | Rows of the same chairs, pools behind                |
| Mud flat     | 150 to 400 m | Low water, ships on their side, you can drive        |

**Reasons to go**: beach races, bags washed ashore, boats to steal. **Reuse**: `shore.ts`, `beach-club`, `beach-width`, `beach-coast`, `PATH.sand`.

## 3. Who may lie beside whom

### One number per zone

| How dry | Zones                            | Real rain in a year                                 |
| ------- | -------------------------------- | --------------------------------------------------- |
| 0       | Wetland                          | Water comes from a river or the sea (K)             |
| 1       | Woodland, grassland, countryside | Above about 500 mm [19] (S)                         |
| 2       | Savannah, bushland               | Change from desert to grass: 250 to 500 mm [19] (S) |
| 3       | Sandy desert, red desert         | Below about 250 mm [19] (S)                         |

**The rule: neighbours differ by 1 at most.** Sources do not agree on savannah, so our four steps are a game rule (I).

### Full table for the land

Yes: may touch. Otherwise: what has to come in between.

|                  | Wetland                  | Woodland | Grassland | Countryside     | Savannah        | Bushland              | Sandy desert             | Red desert               |
| ---------------- | ------------------------ | -------- | --------- | --------------- | --------------- | --------------------- | ------------------------ | ------------------------ |
| **Wetland**      | yes                      | yes      | yes       | yes             | grassland       | grassland or woodland | grassland, then bushland | grassland, then bushland |
| **Woodland**     | yes                      | yes      | yes       | yes             | yes             | yes                   | bushland                 | bushland                 |
| **Grassland**    | yes                      | yes      | yes       | yes             | yes             | yes                   | bushland                 | bushland                 |
| **Countryside**  | yes                      | yes      | yes       | yes             | yes, as a ranch | yes, as a ranch       | bushland                 | bushland                 |
| **Savannah**     | grassland                | yes      | yes       | yes, as a ranch | yes             | yes                   | yes, wide blend          | yes, wide blend          |
| **Bushland**     | grassland or woodland    | yes      | yes       | yes, as a ranch | yes             | yes                   | yes                      | yes                      |
| **Sandy desert** | grassland, then bushland | bushland | bushland  | bushland        | yes, wide blend | yes                   | yes                      | bushland                 |
| **Red desert**   | grassland, then bushland | bushland | bushland  | bushland        | yes, wide blend | yes                   | bushland                 | yes                      |

One extra rule: gold and red sand clash. **One kind of desert per island.**

### City and land

| City zone             | May touch                                                         | Comes in between if not          |
| --------------------- | ----------------------------------------------------------------- | -------------------------------- |
| Downtown, city blocks | Other city zones only                                             | At least one ring of homes       |
| Old town              | City zones, countryside, grassland                                | Homes                            |
| Suburbs, row houses   | All land except wetland                                           | A park or a dam with a road      |
| Apartments            | City, grassland, woodland, bushland                               | Suburbs or a park                |
| Rich side             | All land, also wetland, as villas                                 | -                                |
| Poor side             | City, countryside, bushland, both deserts                         | A road and a strip of waste land |
| Industry              | Countryside, grassland, bushland, both deserts                    | A belt of trees of 30 m          |
| Leisure coast         | City, beach, woodland, savannah, sandy desert                     | A park                           |
| Old waterfront        | City and water only                                               | Homes                            |
| Airport               | Flat land: countryside, grassland, bushland, desert. Not woodland | A strip of grass (we have it)    |
| School, hospital      | Inside homes. Never beside heavy industry                         | One block                        |

A town right against a desert is real: the owner's page has Giza as an example [1] (V).

**The city hides no mistake.** A city block also gets a dryness from the land round it. So a wetland cannot lie on one side
of a small town with a desert on the other. That number also picks the street trees: palms and cacti, or oaks.

### Coast and water

| Land      | Coast that fits (`SHORE`)   | Does not fit    |
| --------- | --------------------------- | --------------- |
| Wetland   | `marsh`, mangrove           | `cliff`, `quay` |
| Woodland  | `park`, `cliff`, `rocks`    | -               |
| Grassland | `park`, `cliff`, dune beach | -               |
| Savannah  | `sand`, `park`              | `marsh`         |
| Bushland  | `cliff`, `rocks`, `sand`    | `marsh`         |
| Deserts   | `sand`, `cliff`, `rocks`    | `marsh`, `park` |

- **Water between islands separates everything.** A desert island beside a swamp island is fine.
- **A river does not count.** It is too narrow. In a desert it gets a green strip of 30 to 60 m on both banks.
- **An islet is one kind all over**, as now. It may not have an odd coast.

### How the ground blends

| Border                  | Width        | How                                                                                     |
| ----------------------- | ------------ | --------------------------------------------------------------------------------------- |
| Land to land, same step | 30 to 50 m   | Loose patches, as in pull request 53. With our points of 24 m that gives up to 48 m (M) |
| Land to land, one step  | 80 to 150 m  | The same with bigger patches. Plants thin out over the same width                       |
| "Wide blend"            | 150 to 300 m | Tufts and bushes of the drier side come in first, then bare spots                       |
| Countryside to land     | A line       | A fence, hedge or ditch. People draw straight lines, so this may be straight            |
| City to land            | 20 to 60 m   | Last gardens, loose trees, a track, billboards. No pavement on the land side            |
| Desert to road          | 2 to 5 m     | Sand on the edge of the asphalt                                                         |
| Land to beach           | 20 to 60 m   | Dunes with grass                                                                        |

### Steps for the generator

1. Give the city zones their place as now (`zoneOf` in `streets.ts`), and leave out the wild part at one side.
2. Pick one direction over the wild part. Sort its big blocks from wet to dry along that line, with a little noise.
3. Share out the steps 0 to 3 along that line by the shares that are switched on.
4. Repair: a block that is more than 1 step drier than a neighbour becomes one step wetter. Repeat until nothing changes.
   It only ever goes down, so it always ends.
5. Pick the kind within a step: savannah or bushland, and one desert per island. Neighbours that belong together get the
   same kind, as `group` in `districts.ts` does.
6. A step that is needed but switched off is still made, one block wide, and the panel says so. Or give the two their own island first.

Test of steps 2 to 4 on made-up islands, 2,000 each (M). I made the blocks up. The real ones were not used.

| Big blocks | Wild part | Wrong before repair | Wrong after | Most rounds | Desert lost |
| ---------- | --------- | ------------------- | ----------- | ----------- | ----------- |
| 45         | 50%       | 12% of islands      | 0           | 2           | 0%          |
| 45         | 30%       | 25%                 | 0           | 3           | 0%          |
| 20         | 50%       | 60%                 | 0           | 3           | 0.1%        |

The shares stayed within 3 points of what was asked. Our main island has room for about 40 big blocks, the others for about 22 (M, estimate).

## 4. Settings

| Setting                                                                       | Kind                                                                     | Default   | What it does                                                               |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------- | -------------------------------------------------------------------------- |
| `wild-share`                                                                  | 0 to 70%                                                                 | **0**     | Part of each island that is wild. 0 is only a city                         |
| `wild-side`                                                                   | Side, or any                                                             | Any       | As `beach-side`                                                            |
| `wild-climate`                                                                | Choice                                                                   | Mixed     | Mixed per island, green, dry, or by hand                                   |
| `grassland` … `red-desert`                                                    | 6 switches: grassland, woodland, wetland, savannah, bushland, and desert | On        | Off: never on the map, except as a needed strip                            |
| `grassland-part` …                                                            | 0 to 100                                                                 | See below | How much, compared with the others, as the coast does                      |
| `desert-kind`                                                                 | Sandy, red, mixed                                                        | Mixed     | One per island                                                             |
| `land-block-size`                                                             | 500 to 2,000 m                                                           | 1,000     | How far main roads lie apart in the wild                                   |
| `wild-tracks`                                                                 | 0 to 100%                                                                | 60        | Roads in the wild that are only a dirt track                               |
| `wild-finds`                                                                  | 0 to 200%                                                                | 100       | Places to discover. At 100% one per 16 ha                                  |
| `animals`                                                                     | 0 to 200%                                                                | 100       | A look setting, not part of the map                                        |
| `row-houses-share`, `apartments-share`, `old-town-share`, `city-blocks-share` | 0 to 40%                                                                 | **0**     | New homes                                                                  |
| `schools`, `hospital-plots`                                                   | 0 to 300%                                                                | 100       | At 100% a school per 1.5 km² of homes, one hospital plot per 8 km² of city |
| `beach-kinds`, `dune-width`                                                   | Choice, 0 to 80 m                                                        | Mixed, 30 | Kinds of beach, width of the dunes                                         |

`countryside-share` stays as it is, outside `wild-share`. Its dryness is 1, so it obeys the same rule.
Default parts: grassland 25, woodland 25, wetland 10, savannah 10, bushland 15, desert 15.
All numbers are I.

**Only a share and a switch per kind of land.** An ordinary zone has 13 settings. With those for every kind the list
would explode: there are 291 settings now (M), and all of them go in a link.

| Preset             | Wild | What is on                                     | For                        |
| ------------------ | ---- | ---------------------------------------------- | -------------------------- |
| Dusk City (as now) | 0    | -                                              | A game that is only city   |
| Green edge         | 25   | Grassland, woodland                            | A calm first try           |
| Marsh coast        | 45   | Wetland, grassland, woodland                   | Boats                      |
| Safari             | 50   | Savannah, bushland, grassland                  | Animals                    |
| Desert strip       | 60   | Sandy desert, bushland. Small neon city        | Speed and looks            |
| Red centre         | 65   | Red desert, bushland, a bit of grassland       | Road trains                |
| Four climates      | 50   | One climate per island                         | Shows everything           |
| Old Europe         | 15   | Old town, city blocks, row houses, countryside | Homes of the other project |

## 5. What it touches in our code

| Where                                      | What happens                                                                                           | Size |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------ | ---- |
| `settings.ts`                              | New zones from number 10, `isWild`, `isOpen`, the new settings                                         | S    |
| `streets.ts` `zoneOf`, `OVER`              | The six steps of section 3. `OVER` may never mix a city block into the wild                            | M    |
| `types.ts` `ROAD`                          | A new class `track`: dirt, 7 m, no lines, no pavement, no lights. 23 files name a road class (M)       | L    |
| `districts.ts`, `themes.ts`                | Names and landmarks for land. Without a theme a wild district has no landmark                          | S    |
| `lots.ts`                                  | `layOpen` from pull request 53, plots for schools and hospitals. Lists by zone number need new entries | M    |
| `things.ts`                                | Trees per hectare in the wild, and what grows where                                                    | M    |
| `terrain.ts` or a new grid                 | A kind of nature per point. **Not in `Terrain` as it is: that is empty on a flat map**                 | M    |
| `islands.ts` `THEMES`                      | Islets of nature. Only when switched on, or old islets change                                          | S    |
| `coast.ts` `suits`                         | Coast that fits the land behind it, dunes                                                              | M    |
| `places.ts`, `transit.ts`, `busstation.ts` | Now they skip only `countryside`. A metro or a bank in the desert, if we forget this                   | S    |
| `drive/vehicles.ts` `MIX`                  | A row per new zone. TypeScript complains until it is there                                             | S    |
| `traffic/people.ts` `CROWD`, `folk.ts`     | A number per zone, new people: pupil, nurse, ranger, camper                                            | S    |
| `play/world.ts` `ground`                   | **Only parks and countryside are soft now. A desert would drive like asphalt**                         | S    |
| `traffic/rounds.ts`                        | Tractors only in `countryside`. Herds can use the same clock                                           | M    |
| `shops/`                                   | Few shops: lodge, roadhouse, farm shop. Lists without the zone give an empty shop                      | S    |
| `score.ts`                                 | `EMPTY` must know the new land. "Every zone is there" would ask for a desert on every island           | S    |
| `draw/art.ts`, `shaders.ts`                | Ground of pull request 53 beside our own wet and white ground                                          | M    |

### Roads in open land

- Now the whole island is cut in big blocks of about 520 m, each with an avenue of 18 m round it. In a desert that is a grid of motorways.
- **Do not join blocks. Change the road.** Joining shapes is hard and can break the network. Between two wild blocks the
  avenue becomes a `track`, except for one through road, which stays asphalt.
- `land-block-size` then makes the wild blocks bigger from the start.
- Every wild block needs a road or a track to the next. No place may be out of reach.

### Speed

Time to make a map on this machine, middle of three runs (M). A phone is slower.

| Map                       | Buildings | Time     |
| ------------------------- | --------- | -------- |
| Default                   | 5,171     | 1,031 ms |
| The same, countryside 60% | 2,144     | 515 ms   |
| City and county           | 4,330     | 1,012 ms |
| Three cities, one state   | 10,576    | 1,979 ms |

- Making it is no problem. **Trees are**: 3 km² of wood at 150 per ha is 45,000. The whole default map has 70,000.
- Trees are worked out only for the land you look at, and nearly free in memory. The cost is drawing them from high up.
- From far away the shader can paint crowns on the ground, as the jungle of pull request 53 does.
- That shader looks up the ground several times per pixel. Not measured on a phone, here or there.

### The map code

- The code covers streets, buildings, places, paths and spots. **Any change to those gives another code and another map.**
- With `wild-share` 0 and no extra dice thrown, old maps can stay the same. Pull request 53 did this: `A7Y9W6` stayed (V).
- Schools, hospitals and better downtown change **every** map. Do those together, and raise `GENERATOR_VERSION` (now 8) once.
- Street trees are not in the code. So a map can look different with the same code.
- Numbers that change with the neighbour rule must only use whole numbers or our own `num.ts`, or browsers differ.

### Risks

| Risk                                                                  | How bad | What to do                                                    |
| --------------------------------------------------------------------- | ------- | ------------------------------------------------------------- |
| Big and empty                                                         | High    | `wild-finds`, one landmark per district, small wild shares    |
| Two branches that change the same files                               | High    | Bring over parts by hand, step by step. Do not merge it whole |
| New zones look alike from above                                       | Medium  | Judge pictures without names. Can you tell them apart?        |
| Bushland and savannah are too close in colour                         | Medium  | Savannah yellow and open, bushland orange and spotted         |
| Trees hide you and your car                                           | Medium  | Fade crowns near you, keep roads free                         |
| Police and traffic get lost off the road                              | Medium  | No traffic on tracks at first                                 |
| A decision says the main island is never mostly countryside (row 134) | Medium  | Question 2                                                    |

## 6. Plan

Every step ends with a playable link and before and after pictures.

| #   | Step                                                                                                              | You see                          | Size |
| --- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------- | ---- |
| 1   | Hospitals: plots, 3 variants, helipad, ambulance door                                                             | A hospital you know from the air | M    |
| 2   | Schools: plots, 4 variants, yard, field, buses                                                                    | A school in every few districts  | M    |
| 3   | Downtown: 3 new themes with a landmark, patterns in the paving                                                    | Three new centres                | M    |
| 4   | Homes: `row-houses` and `apartments` with their variants                                                          | Four kinds of homes from above   | M    |
| 5   | Base for the land: switches, dryness rule, grid of nature, soft ground, trees per ha. With grassland and woodland | First green edge of a city       | L    |
| 6   | Tracks instead of avenues, finds, landmarks                                                                       | A trip out of town worth making  | L    |
| 7   | Bushland, both deserts, the blend                                                                                 | City, bush, desert in one drive  | M    |
| 8   | Wetland and savannah                                                                                              | Boats and flat trees             | M    |
| 9   | Animals: one herd system, 4 kinds first                                                                           | Things move out there            | M    |
| 10  | More beach: dunes and 3 kinds                                                                                     | A wild coast                     | S    |
| 11  | More variants for every zone, old town and city blocks                                                            | No two the same                  | L    |

Steps 1 to 4 can go in any order. Step 5 comes before 6 to 9. Try step 5 on a phone before going on.
Not every variant of section 2 has to come at once: three per zone is enough for a first look.

## Questions for the owner

All GAME. No numbers given: the next free one in `open-questions.md` is 144, and other research may want it too.

1. **Is the wild off by default?** Advice: yes. Presets switch it on.
2. **How wild may the main island get?** Row 134 says never mostly countryside. Advice: 35% at most, other islands up to 70%. A preset may break this.
3. **Are there children at schools?** Advice: no children who can be hit. Older pupils and staff, and an empty yard at night.
4. **Schools and hospitals as single plots, not as a zone?** Advice: plots. A whole district of them looked odd in the other project.
5. **Which homes first?** Advice: row houses and apartments. Old town and city blocks later.
6. **Real animals, and can you hit them?** Advice: herds that run away from you. Never hurt in the first version.
7. **Does a wood hide you from the police?** Advice: yes. It gives the empty land a job.
8. **Real high dunes, or only drawn ones?** Advice: drawn first. High ones after a phone test.
9. **Also jungle, snow, lava and the rest of the 29?** Advice: later. They fit the same rule, but nobody asked for them now.

## What I could not check

- The "countryside report" was not found as a page of its own. The countryside part of `08b` in this folder and the
  owner's study "City maps" were used instead.
- The other thread was not asked anything. Its messages, code and page answered enough. Its tool output was not read.
- Nothing was built or drawn. The neighbour rule was tried on made-up blocks only, not in the generator.
- Not found: the size of spinifex rings, cows per hectare, a good standard for the site of a hospital, and how far apart
  finds lie in other games. Those numbers are mine.
- Street plans of suburbs [11]: the counts per plan would not open.
- Our numbers come from one seed, with your unfinished changes of today in the checkout.
- Speed on a phone, here and in pull request 53.

## Sources

**Opened and read, whole or in part (V)**

- 1 Map making findings, the owner's page `hopi6wso`, version 2, private. Pages "Zones", "Nature", "Lessons" and 38 pictures
- 2 Pull request 53 of this repo, code up to `6b38ca6`: `map/open.ts`, `map/settings.ts`, `map/designs.ts`, `map/yards.ts`,
  `draw/props-nature.ts`, `draw/shaders.ts`, `sketch/world.ts`, and `docs/crime-or-die/map-from-sketch.md`
- 4 [Termite mounds in Kenya, PLOS Biology](https://journals.plos.org/plosbiology/article?id=10.1371/journal.pbio.1000377)
- 5 [USGS, tree islands of the Everglades](https://eros.usgs.gov/earthshots/tree-islands)
- 6 [Area guidelines for schools, England, BB103](https://assets.publishing.service.gov.uk/media/5f23ec238fa8f57acac33720/BB103_Area_Guidelines_for_Mainstream_Schools.pdf), annex B
- 12 [Hedge landscapes, Wikipedia](https://en.wikipedia.org/wiki/Bocage)
- 17 [Dunes, Wikipedia](https://en.wikipedia.org/wiki/Dune)
- In this folder: `08b` (countryside in GTA), `19` (coasts), `17` (districts), and `../map.md`

**Search summary only (S)**

- 3 [Outback roads, RAA 2015](https://www.raa.com.au/-/media/Project/RAA/Web/Files/Motor/Safetyandadvice/Road-safety/Road-assessments/Regional-road-safety-reports/2015-outback.pdf?la=en&hash=CD1103D98200E0042C22F573459812BC)
- 7 [Crowns and trees per hectare, Forestry Commission Bulletin 75](https://cdn.forestresearch.gov.uk/1988/03/fcbu075.pdf)
- 8 [Emergency unit, health facility guidelines](https://www.healthfacilityguidelines.com/ViewPDF/ViewIndexPDF/iHFG_part_b_emergency_unit), [HDR on hospital sites](https://www.hdrinc.com/insights/you-walk-through-door-site-design-healthcare)
- 9 [FAA heliport design](https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_150_5390_2D_Heliports.pdf)
- 10 [Hospital literature study, a student work](https://www.slideshare.net/slideshow/final-literature-study-of-hospital/153139473)
- 11 [Diversifying Suburbia, ACSA 1999](https://www.acsa-arch.org/proceedings/International%20Proceedings/ACSA.Intl.1999/ACSA.Intl.1999.91.pdf). Would not open
- 13 [Round watered fields, Wikipedia](https://en.wikipedia.org/wiki/Center-pivot_irrigation)
- 14 [Players on Blaine County, GTAForums](https://gtaforums.com/topic/627433-blaine-county-70-empty-mountains/). Others there defend it
- 15 [Forest definitions, CBD](https://www.cbd.int/forest/definitions.shtml). Other sources draw the line elsewhere
- 16 [Shape of crescent dunes](https://arxiv.org/pdf/cond-mat/0308100)
- 18 [Simpson Desert](https://en.wikipedia.org/wiki/Simpson_Desert), [picture with distances](https://www.researchgate.net/figure/Linear-dunes-in-the-Simpson-Desert-as-seen-by-an-aircraft-These-dunes-are-oriented_fig4_271767558), [red colour, a study site](https://studyguides.com/study-methods/study-guide/cmmbxc23v6o910190cp7xjrp1)
- 19 [Ricklefs on biomes](https://www.ecologia.polimi.it/wp-content/uploads/2016/03/chap5_ricklefs_biomes.pdf), [EBSCO](https://www.ebsco.com/research-starters/earth-and-atmospheric-sciences/biomes-definitions-and-determinants/)
