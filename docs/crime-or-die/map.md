# Crime or Die: the map recipe

What every generated map must contain, how it is laid out, and how to judge a
result. Design level only. It is concrete enough for the map generator
prototype (decision 85), which starts only when the owner says so. The rules
come from [map-study.md](map-study.md). Decided points carry their number from
[decisions.md](decisions.md). Everything else is **(proposed)**, and every
number is a starting range to tune by playing.

The whole-map pictures `mockups/map-whole.webp`, `map-sheet.webp` and
`map-closeup.webp` were redrawn on 2026-12-22 from the rules below. They show
**one example** with 3 islands, not a fixed layout. Roads are drawn about twice
too wide so you can see them. Where a picture and a rule differ, the rule wins.

## Fixed by decisions

| #       | Rule                                                                                                                                                                      |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 9, 46   | Islands are generated at the start of each run from the seed. Same map every day, new spawns.                                                                             |
| 12, 35  | Straight top-down. Buildings at 3x the R2 lot size; players, cars and trams keep their size.                                                                              |
| 28      | Big buildings line real streets. Entering buildings comes later, so plan doors now.                                                                                       |
| 36, 52  | 1 to 4 islands linked by bridges. A lobby setting, locked for the run.                                                                                                    |
| 37      | Not a grid: varied building shapes, districts, parks, bridges.                                                                                                            |
| 38, 81  | Ramps and jumps; $20 per 0.5 s of airtime plus one combo step.                                                                                                            |
| 40      | The quota does not grow with island count.                                                                                                                                |
| 42      | Police can block bridges from heat 3.                                                                                                                                     |
| 44      | Every island: a city centre in the middle, suburbs around it, parks, docks and industry on the edge.                                                                      |
| 45      | Longer water gaps and bridges. Its sizes are replaced by 138.                                                                                                             |
| 47      | Layout inspired by the big crime-game maps; nothing copied.                                                                                                               |
| 55      | Each morning the team votes on one safehouse to start from.                                                                                                               |
| 61      | One chop shop per island.                                                                                                                                                 |
| 86      | Transit: street trams, an elevated express and an underground metro. Each map picks one, two or all three at random.                                                      |
| 88, 134 | Countryside and hills vary at random per island: none, one hill, up to mostly hilly or rural. The hub gets at most one hilly side. Decision 44 zones always stay.         |
| 89      | Inland water: a river for boats and a concrete storm channel cars drive in to lose police.                                                                                |
| 90, 130 | In the water you swim slowly to shore. A car sinks. A stolen car is lost; a bought one can be repaired the next day.                                                      |
| 91      | One airport per map, on the hub island. The runway raises heat.                                                                                                           |
| 98, 121 | Transit stops refuse players at heat 3 or more. Transit may be used to escape heat 1 and 2.                                                                               |
| 111     | The hub is the biggest island, in the centre, with the main downtown and the airport. Other islands have smaller centres and 1 safehouse; the hub has 2.                  |
| 114     | Banking spot density is a lobby setting. Default 4–6 per normal island, 8–12 on the hub.                                                                                  |
| 129     | Hit-list jobs are spread over the whole island.                                                                                                                           |
| 133     | One hit-list job type is a delivery by boat.                                                                                                                              |
| 135     | 25 to 50 jumps per island, 50 to 100 on the hub. Every island has a safehouse with a water door. Arrests go to a police station; you return at a hospital or the station. |
| 136     | Main roads come from a deck of 5 skeletons, no repeats on a map, plus about 20 district themes.                                                                           |
| 137     | Big blocks between main roads, smaller roads inside them, narrow walking alleys between some buildings.                                                                   |
| 138     | The hub is 5 to 7 km and always the biggest; other islands are 3.5 to 5 km. Every island must be worth the trip.                                                          |

## Scale

"3x" compares our lots with our own R2 mockup, **not** with GTA. Our islands are
still bigger than a GTA city island (1.5–2.5 km). Four islands are about 40–95
km² of land; GTA V has about 48 km² (fan figure). Street widths stay car-sized,
because cars do not grow.

**Island size** is the longer side of the island's bounding box. (proposed)

| Rule       | Hub                   | Other islands                                          |
| ---------- | --------------------- | ------------------------------------------------------ |
| Size       | 5–7 km (decision 138) | 3.5–5 km (decision 138), at least 0.5 km under the hub |
| Elongation | 1–1.2                 | 1–1.5, but the short side is at least 2.8 km           |
| Land area  | 16–38 km²             | 8–20 km², at most 85% of the hub's                     |

Draw the hub first, then the others within what is left. Areas are for an
ellipse; the bay takes a few percent off.

| Size   | Round    | Most stretched allowed |
| ------ | -------- | ---------------------- |
| 3.5 km | 9.6 km²  | 7.7 km²                |
| 4 km   | 12.6 km² | 8.8 km²                |
| 5 km   | 19.6 km² | 13.1 km², hub 16.4 km² |
| 6 km   | 28.3 km² | 23.6 km²               |
| 7 km   | 38.5 km² | 32.1 km²               |

M = measured, E = estimated ±30% (map-study section 4).

| Measure                                     | GTA                                   | Ours (proposed unless numbered) |
| ------------------------------------------- | ------------------------------------- | ------------------------------- |
| Strait                                      | 400–900 m M                           | 0.8–1.5 km                      |
| Big bridge                                  | 400–760 m M                           | 1–1.7 km                        |
| Downtown block                              | 80–155 m M; up to 220 m E             | 106–115 × 130–180 m             |
| Residential block                           | 60–170 m M; up to 200 m E             | 106–125 × 130–280 m, by zone    |
| Industrial block                            | 150–250 m M; up to 400 m E            | 206–306 × 250–400 m             |
| Street / avenue / boulevard / highway width | 8–13 / 13–18 / 26–32 / 20–25 m, drawn | 10–13 / 16–20 / 26–32 / 22–25 m |

Road widths run **kerb to kerb**. Pavement is extra: 3 m a side on streets and
avenues, 5 m on boulevards, none on highways, lanes and alleys. Blocks are
measured kerb to kerb too, so they include their pavement. (proposed)

## 1. One island: zones (proposed)

Zoning follows multiple nuclei (map-study section 6). The CBD sits in the
middle (decision 44). The port, the bridge heads, the airport and the hill town
are secondary nuclei. Wealth runs by direction, and rings set only density and
height.

| Zone                  | Where                                                                                          | Street pattern                          | Height (storeys)                                      |
| --------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------- | ----------------------------------------------------- |
| Downtown (CBD)        | Middle. 1–1.6 km across on the hub, 0.7–1.1 km elsewhere                                       | Irregular grid with diagonal avenues    | 15–60 on the hub, up to ~30 elsewhere; landmark tower |
| Old waterfront        | Along the harbour bay, on the side nearest the CBD                                             | Short organic streets, quays            | 3–8                                                   |
| Inner ring, rich side | Toward the leisure coast or the hills, on higher ground                                        | Regular grid, wide avenues              | 4–10                                                  |
| Inner ring, poor side | Toward the port, on low ground                                                                 | Tight regular grid, many alleys         | 3–6                                                   |
| Suburbs               | Out to the outer edge, between the other zones                                                 | Curving streets, crescents, cul-de-sacs | 1–2                                                   |
| Parks                 | One central park beside the CBD (1.5–3% of land), linear parks on river and coast, small parks | Paths, ponds, ramps                     | —                                                     |
| Industry and port     | The working coast, around the sheltered bay, on flat low ground                                | Huge lots, yards, rail spurs            | 1–3, big footprints                                   |
| Leisure coast         | The most open coast (section 5)                                                                | Beach road, pier, marina, canal pocket  | 2–6                                                   |
| Hills and countryside | By hilliness (section 12), at an outer edge, away from the CBD, the port and the airport       | Winding roads, dirt tracks              | 1–2, villas, farms                                    |
| Airport               | Hub only (decision 91): a flat coastal corner or peninsula                                     | Fenced, one access road                 | 1–3                                                   |

**Target share of land, in %.** Streets are included, and a river or channel
counts for the zone it crosses. Each column adds up to 100.

| Normal island         | None | One hill | Hill wedge | Mostly hilly | Mostly rural |
| --------------------- | ---- | -------- | ---------- | ------------ | ------------ |
| Downtown              | 5    | 5        | 5          | 5            | 5            |
| Old waterfront        | 3    | 3        | 3          | 2            | 2            |
| Rich side             | 10   | 9        | 8          | 6            | 5            |
| Poor side             | 12   | 11       | 10         | 8            | 6            |
| Suburbs               | 41   | 38       | 36         | 25           | 18           |
| Parks                 | 8    | 8        | 7          | 5            | 4            |
| Industry and port     | 14   | 14       | 13         | 11           | 10           |
| Leisure coast         | 7    | 7        | 6          | 5            | 5            |
| Hills and countryside | 0    | 5        | 12         | 33           | 45           |
| **Total**             | 100  | 100      | 100        | 100          | 100          |

The hub, also used for a 1-island map, has three levels (decision 134).

| Hub                   | None | One hill | Hill wedge |
| --------------------- | ---- | -------- | ---------- |
| Downtown              | 5    | 5        | 5          |
| Old waterfront        | 3    | 3        | 3          |
| Rich side             | 10   | 9        | 8          |
| Poor side             | 12   | 11       | 10         |
| Suburbs               | 37   | 34       | 32         |
| Parks                 | 8    | 8        | 7          |
| Industry and port     | 13   | 13       | 12         |
| Leisure coast         | 7    | 7        | 6          |
| Hills and countryside | 0    | 5        | 12         |
| Airport               | 5    | 5        | 5          |
| **Total**             | 100  | 100      | 100        |

If the drawn countryside share differs from the column, keep it, keep downtown
and airport, and scale all other rows so the total is 100 again.

**Districts.** About one per 1.5 km² of land: 5–13 on a normal island, 11–26 on
the hub. Each is 0.15–2.5 km² (countryside up to 4 km²) and has one landmark, at
least 500 m from the next.

**Names.** Build them from our own word lists: a trait or an invented surname
plus a generic word such as Heights, Quay or Yards. Unique per map. Block any
name found in an existing crime game (decision 47).

### District themes (decision 136; the deck is proposed)

A theme sets the look, the landmark and what there is to do. Each may appear
twice on an island at most, never side by side. The airport, the central park
and plain hills need no theme.

| #   | Theme            | Allowed zones         | What you see                                | Landmark      |
| --- | ---------------- | --------------------- | ------------------------------------------- | ------------- |
| 1   | Money Row        | Downtown              | Glass towers, plazas, fountains             | Tallest tower |
| 2   | Night Mile       | Downtown, leisure     | Cinemas, clubs, light signs, most stores    | Giant sign    |
| 3   | Old Customs      | Old waterfront        | Stone warehouses, short crooked streets     | Customs dome  |
| 4   | Fish Quays       | Old waterfront, port  | Market halls, cold stores, small boats      | Clock hall    |
| 5   | Consul Terraces  | Rich                  | Gated villas, hedges, expensive cars        | Domed villa   |
| 6   | Campus           | Rich, suburbs         | Lawns, halls, a sports ground               | Library tower |
| 7   | Market Maze      | Poor                  | Covered stalls, alleys in every block       | Market roof   |
| 8   | Arches           | Poor, industry        | Workshops under a rail viaduct              | Viaduct       |
| 9   | Slab Estate      | Poor, suburbs         | Long flats on lawns, garage rows            | Painted slab  |
| 10  | Repair Row       | Poor, industry        | Garages, tyre stacks, parked wrecks         | Car on a pole |
| 11  | Crescent Gardens | Suburbs, rich         | Curved rows round small greens              | Bandstand     |
| 12  | Mall Fields      | Suburbs               | One mall, huge car parks, garage-roof jumps | Mall dome     |
| 13  | Show Homes       | Suburbs               | Half-built houses, cranes, dirt heaps       | Tower crane   |
| 14  | Racecourse       | Suburbs, countryside  | Oval track, stables, a grandstand           | Grandstand    |
| 15  | Film Lots        | Industry, suburbs     | Hangars and fake street fronts              | Water tank    |
| 16  | Container Stacks | Port                  | Lanes between containers, crane rails       | Gantry cranes |
| 17  | Pier Fair        | Leisure               | Rides, arcades, a wooden pier               | Big wheel     |
| 18  | Boat Town        | Leisure               | Houseboats, jetties, footbridges            | Lighthouse    |
| 19  | Terrace Farms    | Countryside           | Stepped fields, barns, winding lanes        | Windmill      |
| 20  | Quarry           | Countryside, industry | A pit with ledges, dirt ramps               | Digger        |

### Signature feel (proposed)

Each island gets one (map-study pattern 10), on top of its skeleton and themes.

| Signature     | Changes against the normal rule                                                                |
| ------------- | ---------------------------------------------------------------------------------------------- |
| Tight         | Building blocks at the short end of their range, an alley in every city block, streets at 10 m |
| Long and flat | Elongation 1.3–1.5, 3 or more straights over 1 km. Only from 4.2 km up, never the hub          |
| Hilly         | Countryside share at the top of its range, twice the crest jumps                               |
| Watery        | River 100–120 m wide, a canal pocket of 6–8 islets, linear park on both banks                  |

### Blocks at three levels (decision 137; sizes proposed)

1. **Main roads** (highway, boulevard, avenue) frame a **big block**.
2. **Smaller streets** cut it into **building blocks**, each two rows of lots back to back, with fronts on the street.
3. **Walking alleys** run between some buildings, straight through to the next street.

| Zone           | Big block, side | Building block, depth × length | Walking alleys                           |
| -------------- | --------------- | ------------------------------ | ---------------------------------------- |
| Downtown       | 350–500 m       | 106–115 × 130–180 m            | 1–2 per block                            |
| Old waterfront | 300–450 m       | 106–115 × 100–160 m            | 1–2 per block, down to the quay          |
| Rich side      | 400–600 m       | 106–115 × 150–220 m            | In every second block                    |
| Poor side      | 350–500 m       | 106–115 × 130–180 m            | 1–2 per block                            |
| Suburbs        | 500–700 m       | 106–125 × 180–280 m            | In every third block, as a footpath      |
| Leisure coast  | 350–600 m       | 106–115 × 130–220 m            | 1 per block, toward the beach            |
| Industry, port | 500–700 m       | 206–306 × 250–400 m            | None; a lane of 6–8 m through each block |

Example downtown: 3 rows of 110 m plus 2 streets of 12 m = 354 m. That is a big
block of about 350 × 475 m with 9 building blocks.

**Alleys.** 3 m wide, about 106 m long, 15 s at a sprint. On foot always. Bikes
fit at low speed (proposed). A post in the middle of each end stops cars,
including police cars; officers on foot can follow. Alleys never dead-end, and
those of neighbouring blocks line up where they can, so you can cross a whole
big block on foot.

**No dead middle.** Two rows of 50 m lots plus pavements fill the depth. Every
piece of a block belongs to a lot, alley, lane or park. If an odd shape is
deeper than 125 m (306 m in industry), cut it again. A leftover wider than 20 m
becomes a pocket park, court or car park with a way in on two sides.

### Lots and buildings (proposed)

Lot sizes follow the approved 3x picture: about 34–90 m wide and 50–53 m deep.

| Zone           | Lot width × depth (m) | Coverage | Setback | Footprints                                                |
| -------------- | --------------------- | -------- | ------- | --------------------------------------------------------- |
| Downtown       | 35–90 × 50–54         | 80–100%  | 0 m     | Tower, podium + tower, courtyard, L, U, full lot          |
| Old waterfront | 35–60 × 50–54         | 60–80%   | 0 m     | Warehouse row, narrow front, L, U, courtyard, market hall |
| Rich side      | 40–70 × 50–54         | 40–60%   | 3–6 m   | L, U, courtyard, slab, twin block, villa                  |
| Poor side      | 35–60 × 50–54         | 50–70%   | 0–2 m   | Terrace, slab, L, U, courtyard, shop + flats              |
| Suburbs        | 35–50 × 50–59         | 20–35%   | 6–12 m  | House, L house, house + garage, twin, row, bungalow       |
| Industry, port | 90–200 × 100–150      | 40–60%   | 5–10 m  | Shed, shed row, tanks, L hall, open yard, silo group      |
| Leisure coast  | 35–90 × 50–54         | 40–60%   | 0–5 m   | Hotel slab, U, arcade, low shop row, pavilion, villa      |
| Countryside    | 80–200 × 80–200       | 5–10%    | 10+ m   | Villa, farmhouse, barn group, cabin, greenhouse, ruin     |

**Height:** 3.5 m a storey, 5 m for a shop ground floor, 8 m a storey in industry.

### Island zoning sketches (for the designer)

Two different arrangements, north up, not to scale. They are examples, **not
templates**. Place the airport, canal pocket, rich side, hills and channel by
their own rules and draws, never as one fixed set.

**A. Normal island, hill wedge, twin riverside roads.** The hub lies to the north.

```
 ~  ~  ~  ~  #  ~  ~  ~  ~  ~  ~  #  ~  ~  ~  ~
 ~  ~  K  K  K  K  ~  ~  ~  K  K  K  K  ~  ~  ~
 ~  s  I  I  v  K  ~  ~  ~  K  I  I  I  s  ~  ~
 ~  s  I  I  v  p  p  ~  ~  w  p  p  I  s  s  ~
 ~  f  s  v  p  p  w  =  c  =  w  p  p  s  s  ~
 ~  ^  v  s  p  D  D  =  c  =  D  D  p  s  s  ~
 ~  ^  ^  s  p  D  D  =  c  =  D  D  s  s  s  ~
 ~  ^  ^  s  s  D  D  =  c  =  D  D  s  s  s  ~
 ~  ^  ^  =  =  =  =  =  c  =  P  P  s  s  s  ~
 ~  ^  ^  c  c  c  c  c  c  =  P  P  s  s  s  ~
 ~  ~  ^  =  =  =  =  =  =  =  r  s  s  s  ~  ~
 ~  ~  f  r  r  r  r  r  r  r  r  s  s  ~  ~  ~
 ~  ~  B  B  B  B  B  B  B  B  B  m  ~  ~  ~  ~
```

**B. Hub, one hill, loop and spokes.** Two islands to the west, one to the east.
One `#` per link.

```
 ~  ~  ~  B  B  B  B  B  B  B  B  m  ~  m  m  ~  ~  ~
 ~  ~  s  r  r  r  r  r  r  r  r  r  m  m  s  ~  ~  ~
 ~  K  I  s  s  r  r  P  P  r  r  s  s  s  s  s  ~  ~
 #  K  I  I  p  =  =  =  =  =  =  =  s  s  s  s  ~  ~
 ~  K  K  I  p  =  D  D  D  D  D  =  s  s  s  s  ~  ~
 ~  ~  ~  ~  w  w  D  D  D  D  D  =  =  =  =  =  =  #
 ~  ~  ~  ~  c  c  c  D  D  D  D  =  s  s  s  s  ~  ~
 #  K  K  v  p  =  c  D  D  D  D  =  s  s  s  s  ~  ~
 ~  K  I  v  p  =  c  =  =  =  =  =  s  s  s  s  ~  ~
 ~  I  I  v  p  p  c  P  s  s  s  =  =  =  A  A  ~  ~
 ~  ~  I  v  s  s  c  s  s  s  s  s  s  A  A  A  ~  ~
 ~  ~  ~  v  v  s  c  ^  ^  s  s  s  s  A  A  A  ~  ~
 ~  ~  ~  ~  v  ^  ^  ^  ^  f  s  s  s  s  ~  ~  ~  ~
 ~  ~  ~  ~  ~  ~  ^  ^  f  ~  ~  ~  ~  ~  ~  ~  ~  ~

 D downtown  w old waterfront  r rich  p poor dense  s suburbs  P park  B beach
 m marina and canal islets  K port  I industry  A airport  ^ hills  f forest
 c river  v storm channel  = highway (some links left out)  # bridge  ~ water
```

## 2. Coast and terrain (proposed)

| Element     | Rule                                                                                                                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shape       | A rounded mass of 3–6 lobes, elongation by the Scale section, coast moved by noise 5–8% of the island size at most.                                                                                   |
| Jaggedness  | Perimeter / convex hull perimeter 1.1–1.5, measured on the smoothed outline at a fixed 50 m step. A guess: no source measured it. Smooth with bays, never fractal.                                    |
| Harbour bay | On the working side, one of the 3 routes below. Mouth 300–500 m, on the hub 400–800 m. Enclosure over 0.6: from the middle of the bay, over 60% of all directions hit land or breakwater within 2 km. |
| Quays       | Flat strip 100–300 m deep along the bay; 3–6 comb piers 150–300 m long; 0.6–1.2 km of working quay, on the hub 1–2 km.                                                                                |
| Beach       | On the leisure coast: 1–2 km long, on the hub 1.5–3 km; 80–200 m of sand.                                                                                                                             |
| Cliffs      | Where hills meet the sea: 0–30% of the coast, by hilliness.                                                                                                                                           |
| Hills       | Set by hilliness (section 12). Never downtown. They rise gently from the suburbs; cliffs at the sea.                                                                                                  |
| Islets      | 2–4 per map, on purpose, each one pocket (a mansion, a lighthouse, a fort). No stray islets under 0.05 km².                                                                                           |

| Bay route    | Rule                                                                                                                 |
| ------------ | -------------------------------------------------------------------------------------------------------------------- |
| Deep bay     | Cuts straight toward the CBD: 500–900 m long, on the hub 1–1.5 km. At least 400 m of land stays before the CBD edge. |
| Hooked bay   | Enters 30–45° to one side of the line to the CBD and bends behind a headland. 400–800 m long, hub 0.8–1.2 km.        |
| Open harbour | A shallow curve, 800–1,400 m wide and 200–400 m deep, closed by two breakwaters that leave the mouth open.           |

There is no wind parameter. "Sheltered" means enclosure as above, and "exposed"
means facing open sea.

**Levels**, so it is clear what passes over what (heights in metres, proposed):

| Level           | Height | What                                                                          |
| --------------- | ------ | ----------------------------------------------------------------------------- |
| Metro           | -12    | Tunnels, also under straits                                                   |
| Channel         | -5     | Storm channel floor; streets and highways cross above it                      |
| Ground          | 0      | Streets, avenues, trams, highway outside the core. Hills add their own height |
| River bridge    | +4     | Low deck with short approach ramps; boats fit under                           |
| Raised          | +8     | Highway over the inner city, express viaduct                                  |
| Interchange top | +16    | Third level of a big interchange                                              |
| Strait bridge   | +25    | Main span of a big crossing                                                   |

**Height seen from above** (top-down pseudo-3D, design level):

- Drop shadows grow with height: buildings, bridges, raised highways and cars in the air.
- Contour shading: each step of ground height is a little lighter, with a darker edge line.
- Cliffs and hill faces lean outward from the screen centre, like buildings (decision 12).
- Crests get a light highlight, so a jump reads before you hit it.

## 3. Water (proposed)

Boats are in v1 (decision 24), so water must give real routes. The river and
the storm channel are decided (decision 89); the layout is proposed.

| Feature       | Rule                                                                                                                                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| River         | One boatable river per island, 60–120 m wide, within 500 m of the CBD, out at the head of the harbour bay. A low bridge wherever an avenue, boulevard or highway meets it, plus street bridges so no gap in the city is over 500 m. Linear park on one bank. |
| Storm channel | One dry concrete channel, 40–80 m wide. It starts in the hills, or at a storm basin in the suburbs without hills. It passes under highways. Ramps in and out every 600–900 m. The best chase lane (study rule 6).                                            |
| Keeping apart | River and channel start on different slopes, never cross, and stay at least 400 m apart. The channel never ends in the bay head.                                                                                                                             |
| Canal pocket  | On the leisure coast: 3–8 small islets with jetties, channels 30–60 m wide, footbridges and low road bridges.                                                                                                                                                |
| Lake          | A dam lake in the hills when hilliness is "mostly hilly" or "mostly rural" (section 12).                                                                                                                                                                     |
| Boat routes   | Round the coast, up the river, through the canals, across the straits. Every island has a safehouse with a water door (decision 135).                                                                                                                        |
| Boat jobs     | For the boat delivery job (decision 133): at least 4 public jetties per island, on the bay, the river, the leisure coast and one more shore. A moored boat at 2 or more of them. Pick-up and drop-off at least 1 km apart by water.                          |
| Police        | Patrol boats from heat 2, fewer than cars.                                                                                                                                                                                                                   |
| In the water  | You swim slowly to shore; a car sinks (decisions 90, 130). No shooting while swimming; climb out at steps or beaches. (details proposed)                                                                                                                     |

| River route | Rule                                                                                                       |
| ----------- | ---------------------------------------------------------------------------------------------------------- |
| Straight    | From the hills or an inland pond, along one side of the CBD within 300 m of its edge, to the bay.          |
| Bend        | Same source, but curves round the far side of the CBD, 100–500 m from its edge, over at least 120°.        |
| Across      | Open at both ends: from a side or leisure coast right across the island to the bay. Boats can cut through. |

| Channel route | Rule                                                                                                       |
| ------------- | ---------------------------------------------------------------------------------------------------------- |
| Port run      | Through the poor ring and industry, out at the port, 400 m or more from the bay head.                      |
| Side run      | Between the inner ring and the suburbs to a side coast. Ends in a wide outfall with a jump over the beach. |
| Arc           | A quarter to half circle round the CBD, 400–900 m from its edge, then out at the port or a side coast.     |

If two routes cannot keep their distance on a small island, redraw the channel
route first, then the river route.

## 4. Roads (proposed)

| Class         | Spacing                                                | Width                       | Min curve radius | Feel                                        |
| ------------- | ------------------------------------------------------ | --------------------------- | ---------------- | ------------------------------------------- |
| Highway       | By skeleton, exits every 0.6–1 km                      | 22–25 m                     | 150 m            | Fast, no people                             |
| Boulevard     | 1–3 diagonals through the CBD, coastal road            | 26–32 m                     | 100 m            | Long straights, medians                     |
| Avenue        | Every 300–700 m: the sides of a big block              | 16–20 m; with trams 19–20 m | 60 m             | Main district roads, 4 lanes                |
| Street        | Round every building block                             | 10–13 m                     | 20 m             | Turns and shortcuts                         |
| Lane          | Through industry blocks, courts and yards              | 6–8 m                       | 10 m             | Cars fit, slowly                            |
| Walking alley | Between buildings (section 1)                          | 3 m                         | —                | On foot; bikes (proposed). Lose police cars |
| Dirt track    | Hills, beach, park; every 500–800 m in the countryside | 5–7 m                       | 15 m             | Off-road, jumps                             |

### The five highway skeletons (decision 136; numbers proposed)

Each island on a map draws a different one.

| Skeleton             | Rule                                                                                                                                                                         | Limits                           |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Loop and spokes      | A closed loop 250–450 m outside the CBD edge. 3–5 spokes out to crossings, port, airport or hills.                                                                           | —                                |
| Shore ring           | A closed ring 300–600 m inland, behind the port and beach. 2 boulevards cross the island through the CBD and join it.                                                        | Not on "mostly hilly"            |
| Coastal trunk, spurs | One trunk along the leisure or a side coast, 200–500 m inland, 60–80% of the island's length. 3–4 spurs inland, 0.8–1.2 km apart; one ends at the CBD edge, one at the port. | First choice for "long and flat" |
| Cross                | Two highways meet at 70–110° in one full interchange, 200–400 m outside the CBD edge. The four arms run to within 500 m of four different coasts.                            | —                                |
| Twin riverside roads | One highway on each bank, 60–150 m from the water, from the bay to the upper river. 3–5 joining bridges, 500–900 m apart.                                                    | At least 2 km of river           |

For all five:

- Every crossing, the port and the airport join the skeleton. Where it does not pass within 300 m, add one highway or boulevard link. That link is the only second pattern allowed (study rule 4).
- Total highway length: 0.4–0.9 km per km² of land.
- It is raised where it cuts the old waterfront, the poor ring or the CBD edge, and at ground level elsewhere.
- **Interchanges:** a full one (2–3 levels, about 400 × 400 m, ramp radius 50 m) only where two highways meet. All other exits are simple ramps to an avenue, about 200 × 150 m. Reserve this land with the highway.
- Hill roads wind 1.2–1.5x the straight line. Tunnels go only where a highway meets the hills.

**Street texture.** Streets follow the coast, the river banks and the highway
lines. Downtown adds a radial pull. Each zone uses its own street pattern
(section 1), so the map is never one grid.

**Jumps.** 25–50 per island, 50–100 on the hub (decision 135). Within that, one
per ~0.4 km² of land: 25 on the smallest island, 49 on a round 5 km one, 96 on a
round 7 km hub. At least 70% in the city. (spread proposed)

- Where: piers, channel banks, port ramps, the runway ends, interchange gaps, garage roofs, construction sites, crests.
- Run-up: a straight of at least 120 m. The ramp stands at least 60 m from a junction, in line with the run-up.
- Ramp: 6–8 m wide, about 10 m long, 2–2.5 m high.
- Landing: clear and in line, at least as long as the jump at top speed plus 40 m to brake. No building, junction or water in it.
- Over water, only where a car at 70% of top speed still reaches the far side.
- Pay: decisions 38 and 81.

## 5. Many islands (proposed)

| Islands | Arrangement                                                                                                                                      | Links                                   |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| 1       | One island, open sea all round. It is the hub                                                                                                    | —                                       |
| 2       | Side by side; the working coasts face each other across the strait                                                                               | 2 crossings                             |
| 3       | The hub in the middle, the others 120–180° apart                                                                                                 | 2 crossings per hub link                |
| 4       | Hub and 3 others. Two are neighbours, about 43–57° apart seen from the hub, and linked. The third sits opposite that pair, about 150° from each. | 2 per hub link, 1 on the neighbour link |

Solve the exact neighbour angle from the island sizes, so that the straits
hub–A, hub–B and A–B are all 0.8–1.5 km. An even 120° spacing would leave about
6–7.5 km of water between A and B.

| Point         | Rule                                                                                                                                                                                                                                                                    |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sides, others | The working coast faces the hub. The leisure coast faces open sea, on the far side.                                                                                                                                                                                     |
| Sides, hub    | The working coast faces another island: the linked pair with 4 islands, either one with 3. The leisure coast is the widest stretch of open sea, at least 90° round from the working coast.                                                                              |
| One island    | The working side is random; the leisure coast is opposite.                                                                                                                                                                                                              |
| Straits       | 0.8–1.5 km at the crossings. Islets in the strait can carry a bridge pier.                                                                                                                                                                                              |
| Crossings     | Two of different kinds per hub link: a highway suspension bridge on the CBD axis at the narrowest point, plus a lift bridge or a tunnel. If the express is in the mix, the second crossing is a lift bridge that carries it. The neighbour link is a suspension bridge. |
| Bridge heads  | Become small nuclei: a petrol stop and a store. Banking spots: section 8.                                                                                                                                                                                               |
| Police        | From heat 3 they block the crossing ahead (decision 42). The other crossing and boats stay as escapes.                                                                                                                                                                  |
| Variety       | No two islands share a signature, a skeleton or an island special. No two share the same bay and river route together.                                                                                                                                                  |

### A reason to visit every island (decision 138; design proposed)

Every island has the full basics: safehouse, chop shop, banking spots, stores,
job sites, jumps. On top of that it gets one **island special** that exists
nowhere else on the map. The hub's special is the airport. The others draw from
this deck, no repeats:

| Special      | Where it goes            | Why you go there                                                   |
| ------------ | ------------------------ | ------------------------------------------------------------------ |
| Stunt ground | Quarry, hills or suburbs | 8 or more jumps in one line, the longest airtime on the map        |
| Car works    | Industry                 | A yard with 15–25 parked cars, always some of the dearer models    |
| Fuel depot   | Industry, port           | Tanks that set each other off: the biggest damage chain on the map |
| Mega store   | Suburbs, leisure         | 6–8 tills under one roof, the best hold-up spot                    |
| Freight port | Port                     | Stacked goods to smash, and the most boat jobs                     |
| Mansion park | Rich side, an islet      | Rare parked cars, boats and glass houses, but quick police         |

- A special covers 0.15–0.4 km² and counts for the zone it stands in. It sits on an avenue, at least 800 m from a bridge head, and shows on the minimap from day 1.
- **Every day** each island has at least one of the day's wanted car models, one big set piece per district and enough free job sites for the whole team.
- **Close enough:** from the hub's downtown to any special in at most 6 minutes by car. A transit stop within 500 m.
- **Fair:** a smaller island is denser, not emptier. Its earning spots per km² of city are at least 90% of the hub's. Earning spots are stores, set pieces, jumps and job sites.

## 6. Airport (decision 91; layout proposed)

| Point  | Rule                                                                                                                                                                                        |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Count  | One per map, on the hub island (decision 91).                                                                                                                                               |
| Where  | A flat coastal corner or peninsula, away from the hills, not next to downtown.                                                                                                              |
| Kind   | One of five (row 176): a small airfield, one runway with a curved terminal, two runways that cross, a runway in the sea, a big hub. Which one, and how big, follows the size of the island. |
| Access | One highway link, a service gate, a transit stop (section 7).                                                                                                                               |
| Fence  | Fenced. The runway raises heat (decision 91): heat 2 at once. (level proposed)                                                                                                              |
| Play   | The longest straights on the map, baggage-ramp jumps, parked planes as a big wreck set piece. No flying in v1.                                                                              |

## 7. Transit (decision 86; layouts proposed)

The game supports three systems. Each island picks its own random mix: one, two or
all three on the hub, often one or none on a small island (decisions 86 and 180,
parameter in section 12). Buses run on every island. They start at the bus station
and at the outer train stations, and go into the quiet streets where no train
comes. They also go where the trains go, but slower, because of the traffic
(decision 180). Every system works as fast travel
(decision 8): from any stop, ride to any stop on any network the map has. Heat
freezes during the ride (decision 84). Riding away from heat 1 or 2 is allowed
(decision 121); stops refuse players at heat 3 or more (decision 98). A ride
takes 5–20 s (proposed).

| System            | Layout (proposed)                                                                                                                                                                                                          | Seen from above     |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Street trams      | 2–3 lines per island, 3–5 on the hub, on boulevards and on avenues of at least 19 m, through the CBD, inner ring and suburbs. Stops every 300–450 m. Trams run in the world and flatten cars.                              | Yes                 |
| Elevated express  | A steel viaduct 7.6 m above the widest roads, with its legs between the lanes. It stays on its island. Stops every 0.8–1.3 km, always at the CBD, port, airport, beach and every hub link.                                 | Yes, casts a shadow |
| Underground metro | Radial lines from the CBD to the nuclei and, through tunnels, to other islands. Stops every 0.7–1.2 km. Street entrances with stairs and a lit sign.                                                                       | Entrances only      |
| Buses             | 6 lines on an island, about 10 on the hub, more on a bigger one, until 93% of the city lies near a stop. Stops every 380 m with a shelter on both pavements. One bus station near the CBD, and a line over every hub link. | Yes                 |

| Rule                | Design (proposed)                                                                                                                                                                                                                                                                         |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Coverage            | 90% of city land (no countryside, no airport) lies within 800 m of a stop, or within 1.2 km on a map without trams.                                                                                                                                                                       |
| Stop count          | Without trams: at least one stop per 3 km² of city and never under 4, so at least 4–7 on a normal island and 5–13 on the hub.                                                                                                                                                             |
| A system on its own | Metro: 2 lines across the CBD up to 4 km, 3 up to 6 km, 4 above that. Express: a full ring through the outer nuclei plus one line through the CBD.                                                                                                                                        |
| Between islands     | Every island links to the hub by at least one system: buses always, over the bridge, and the metro through a tunnel.                                                                                                                                                                      |
| Airport             | The airport always gets a stop on the fastest system in the mix: metro, then express, then trams.                                                                                                                                                                                         |
| Boards              | Every stop has an information board: a map with the lines, the stops in order, where you are and where you can change, and the exits (decision 178).                                                                                                                                      |
| Names and exits     | A station is named after its district, a stop next to it has the same name. Exits have a letter and say where they lead. They are clearly marked at every stop (decision 178).                                                                                                            |
| Metro view          | Going down fades the city to nearly black (decision 177). It is the same view the building interiors need (decision 28).                                                                                                                                                                  |
| Metro and police    | Stations are walkable on foot, tunnels not yet (decision 179). Police lose sight there, like the search circle (decision 58). They follow only if they saw you go in. At heat 3 or more the entrances refuse you too (decision 98), so it helps at heat 1–2, or if you are already below. |
| Metro risk          | The study's warning: a metro with few stops feels useless. Keep the counts above, never a cutscene ride.                                                                                                                                                                                  |

### Stations and stops (decision 181)

Built after real ones all over the world: [research 26](research/26-stations-metro-and-elevated.md)
and [27](research/27-train-stations-and-tram-stops.md). The road, the depth and the
place decide which plans fit. Two in a row are never the same.

| System   | Plan            | What it is                                                                               |
| -------- | --------------- | ---------------------------------------------------------------------------------------- |
| Metro    | Two doors       | Shallow and small. A room with gates per direction, each on its own side of the road     |
|          | Sides           | A platform on both sides, a hall above with gates and four stairs                        |
|          | Island          | One platform. The tunnel spreads before it                                               |
|          | End halls       | A high open vault, with a hall at one end or at both                                     |
|          | Three platforms | The busiest one: on in the middle, off at the sides                                      |
|          | Pylons          | Deep: three halls next to each other with thick walls, and escalators                    |
|          | Below           | The lower of two lines that meet. You come from the platforms above it                   |
| Elevated | Straight        | One stair up on each pavement, for one direction each                                    |
|          | Footbridge      | The same, with a bridge over the trains                                                  |
|          | Street hall     | A hall on the street under the tracks, with zebras to both pavements                     |
|          | Middle          | One platform between the tracks, stairs between the lanes                                |
|          | Hall below      | A hall one floor up, with four stairs. The railway lies 1.3 m higher there               |
| Tram     | On a wide road  | Two platforms, two platforms past each other, or one in the middle                       |
|          | On a narrow one | Thin platforms, a pavement that grows out to the rails, a raised lane, or nothing at all |
|          | End of the line | Buffers, and an easy way round them                                                      |

- **Looks:** 14 for the metro, 5 for the elevated railway, one make of tram stop per island.
- **Exits:** a letter per exit, A in the north-west and then clockwise. The same letter hangs
  over the door in the hall. The board says it when an exit has trains for one direction only.
- **Walkable:** every platform can be reached from the street, over stairs that are not too
  steep and never cut through a train. Tests walk every station.
- **No lifts yet.** Long stairs are escalators.
- **Where on the street (decision 184):** on a straight piece of road, never in a
  bend or in the split of a Y. From the end of the stop to any crossing, small streets
  too, there are 24 m for a tram (15 at least) and 18 m for a bus (10 at least).
- **How often (decision 185):** a bus every 6 minutes per line, the rest every 2.
- **Passages (decision 189):** straight out of the wall of the hall, only square corners,
  never through a wall or a train, and a small landing where the stairs begin.
- **End of the line (decision 188):** a turning loop to the other side of the station.
  The metro has it in the ground, the elevated railway over the next block, on single
  legs that never stand in a street. No house or tree stands under it. A tram, or an
  elevated train without room for a loop, changes track before its last stop. A bus
  turns on the junction.
- **Metro depth (decision 192):** every line on an island has a depth of its own, 5 m below
  the one above it, so tunnels never meet. A line through the sea is as deep on both sides.
- **Bends:** part of a circle. Trams at least 10 m, elevated trains 14 m, metro tunnels
  45 m where that fits. Two corners close to each other become one bend.
- **Driving (decisions 186, 187):** everything speeds up and brakes slowly, about 1 metre
  per second faster every second. A bus pulls in to the kerb at its stop.

## 8. Places and services (proposed)

| Place                    | Rule                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Banking spots            | Count set by the lobby's banking density, locked for the run (decisions 114, 135). Default 4–6 on a normal island, 8–12 on the hub. The default follows size: 4 at 3.5 km to 6 at 5 km; 8 at 5 km to 12 at 7 km on the hub. First one in the CBD (two on the hub), then one per link, near one of its bridge heads, then spread the rest. (scaling and placement proposed) |
| Banking distance         | Default density: 90% of city streets within 1.4 km of a spot, in a straight line. Other densities: 1.4 km × √(default count / count), so half the spots gives 2 km.                                                                                                                                                                                                        |
| Safehouses               | 1 on a normal island, 2 on the hub (decision 111), each with a water door (decision 135), so boats can bank and bought boats wait there (decision 109). On the river or bay, 0.4–1 km from the CBD centre, so no street is much over 3.5 km away on a normal island. The hub's second one is on another shore, at least 2.5 km from the first.                             |
| Parked cars              | 3–5 within 100 m of every safehouse each morning, because a run starts without a car (decision 54).                                                                                                                                                                                                                                                                        |
| Job sites                | Spread over the whole island (decision 129): at least 2 usable sites per district, no two sites of one player's day in the same district. Boat jobs: section 3.                                                                                                                                                                                                            |
| Chop shop                | One per island, in industry (decision 61).                                                                                                                                                                                                                                                                                                                                 |
| Respray                  | Two per island, one near a highway exit.                                                                                                                                                                                                                                                                                                                                   |
| Hospital, police station | One each per ~8 km² of city; at least one each per island, both on an avenue. An arrest drives to the station, so keep them at least 800 m apart.                                                                                                                                                                                                                          |
| Stores                   | 4–6 in a downtown district, 2–3 in other city districts, 1 at a bridge head or small town. On avenues.                                                                                                                                                                                                                                                                     |
| Set pieces               | 2–3 sites per district, so the daily one can move: fuel stations (one per ~4 km² of city, on avenues), billboards, cranes.                                                                                                                                                                                                                                                 |
| Doors                    | Every lot stores a street-facing door point now, for interiors later (decision 28).                                                                                                                                                                                                                                                                                        |
| Start                    | The team votes on one safehouse each morning (decision 55).                                                                                                                                                                                                                                                                                                                |

## 9. Travel times (proposed)

Speeds: walk ~4 m/s, sprint ~7 m/s (decision 39), car in town ~15 m/s, car on a
highway ~35 m/s, boat ~20 m/s. Road trips include the 1.15–1.4 detour.

| Trip (4 km island, 6 km hub)   | Car, streets                                   | Car, highway | Boat                   | Transit, stop to stop |
| ------------------------------ | ---------------------------------------------- | ------------ | ---------------------- | --------------------- |
| Downtown to any coast          | 2.5–3 min                                      | 1–1.5 min    | —                      | 15–30 s               |
| Edge to edge                   | 5–6 min                                        | 2.5–3.5 min  | ~5 min round the coast | 15–30 s               |
| Downtown to the hub's downtown | —                                              | 3.5–4.5 min  | 4.5–6 min              | 15–30 s               |
| To the nearest banking spot    | Under 1 min in the CBD, up to ~2 min elsewhere | —            | —                      | —                     |

Transit is the 5–20 s ride plus about 10 s for the stairs and the network map.
The way to the stop comes on top.

On-island trips scale with size: 3.5 km about -10%, 5 km +25%, the hub +25% to
+75%. A 15-minute day (decision 16) covers two or three districts, or one trip
to another island and back with about 6 minutes to work there.

## 10. Generation order (design level, proposed)

Each stage has its own seed stream, so changing one stage does not shift the
others. A step uses only what earlier steps made. Steps 2–11 run per island,
except the crossings and the lines between islands. Store the generator version
with the run.

1. **Plan:** draw section 12 in its order: hub size and shape, other sizes, hilliness, signatures, skeletons, routes, specials. Then set positions, straits, sides, the CBD point, the port, airport and hill sites, and the bridge anchors.
2. **Coast:** lobes, noise, smoothing, then carve the harbour bay by its route. Keep the anchors, remove stray islets, add the planned ones.
3. **Reserve** the CBD, port and airport as flat land, and the hill site.
4. **Terrain:** hills by hilliness, light erosion, the dam lake if any. Reserved flat land stays flat.
5. **Zone field:** grow the zones from the reserved sites to the shares of section 1. Place one district seed per 1.5 km².
6. **Water:** river, storm channel, canal pocket by their routes. Classify the coast as beach, cliff, quay or marsh.
7. **Themes and reserves:** give each district seed a theme its zone allows. Reserve the parks, the island special and one landmark plot near each seed.
8. **Highways:** the skeleton, interchanges and crossings, plus the corridors for express and metro.
9. **Main roads:** boulevards and avenues that frame the big blocks, wide enough where trams run. Cut the districts along them round their seeds and name them.
10. **Streets, then lots:** cut big blocks into building blocks, clean up junctions, add loops. Split into two rows of lots, repair slivers and leftovers, cut the walking alleys between lots, pick footprints and heights.
11. **Stops, places, jumps:** transit lines and stops, banking spots, safehouses, shops, job sites and services on suitable lots, then jumps.
12. **Score** (section 11), first per island, then the whole map.

**When a check fails**

- Repair locally first. Then redo only the stage that failed, on that island, with the next seed variant, and the stages after it. At most 3 tries per stage and 10 per island.
- Pass = all hard checks, and a score of at least 0.75. After the last try, keep the best-scoring version that passes the hard checks.
- If no version passes them, build that island from a plain preset: no coast noise, one hill at most, straight river, port run, same skeleton and special. It must pass the hard checks for every seed, so any typed seed gives a map.
- A redone island keeps its anchors, so the other islands stay as they are.
- Log every failed check with its seed.

**Time budget:** about 2 s per island including retries, under 10 s for a
4-island map. No source gives a benchmark, so the prototype measures each stage first.

**Output** (one object per map): seed, generator version, lobby inputs, drawn
parameters and scores. Units are metres, the origin is the map centre, x runs
east and y runs south. Layers per island:

| Layer   | Stored as                                                                         |
| ------- | --------------------------------------------------------------------------------- |
| Land    | Coast outline with coast types, height grid at 15 m                               |
| Water   | River, channel and canal shapes, ramps, jetties                                   |
| Zones   | Zone and district polygons, with name, theme and landmark                         |
| Roads   | Nodes and edges, with class, width and level; walking alleys are their own class  |
| Lots    | Polygon, zone, front edge, door point, footprint, storeys                         |
| Transit | Lines and stops, with system and level                                            |
| Places  | Point, kind and lot; the island special; jumps with direction, run-up and landing |

## 11. Good-map checklist (scored automatically, proposed)

**Hard checks.** All must pass.

| Area   | Check                                                                                                                              |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Land   | Island count as set. Hub 5–7 km and biggest by size and land; others 3.5–5 km. Straits 0.8–1.5 km at the crossings                 |
| Zones  | Every decision 44 zone present; airport on the hub; harbour bay on the working side                                                |
| Water  | River reaches the sea; river and channel do not cross                                                                              |
| Roads  | One connected network per island. Every hub link has 2 crossings, the neighbour link 1. No skeleton twice on a map                 |
| Roads  | No road in water except on a bridge or in a tunnel                                                                                 |
| Lots   | No landlocked lots, and no dead middle: no unassigned land inside a block after repair                                             |
| Places | Banking spots, safehouses, chop shop and jumps in the decided numbers, all reachable by road. Hospital and station on every island |
| Visit  | Every island has its own special, found on no other island of the map                                                              |

**Scored checks.** Each gives 1 on target and falls in a straight line to 0 when
the value is off by half the target limit. Yes/no checks give 1 or 0. The score
is the weighted average. Targets are starting guesses.

| Area   | Check                                                                                                                                                                                       | Target                                                             | Weight |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------ |
| Land   | Coast jaggedness (section 2)                                                                                                                                                                | 1.1–1.5                                                            | 1      |
| Land   | Harbour                                                                                                                                                                                     | Mouth by section 2, enclosure > 0.6                                | 1      |
| Water  | River distance to the CBD                                                                                                                                                                   | Within 500 m                                                       | 1      |
| Zones  | Shares against section 1: sum of abs(share − target) / 2                                                                                                                                    | < 0.05                                                             | 2      |
| Zones  | Rich side touches the leisure coast or the hills                                                                                                                                            | Yes                                                                | 1      |
| Zones  | Themes: allowed zone, twice at most, never side by side                                                                                                                                     | Yes                                                                | 1      |
| Roads  | Detour ratio: road / straight distance, mean over 500 random point pairs on one island. Not Boeing's circuity, which works per street segment                                               | 1.15–1.4                                                           | 2      |
| Roads  | Dead ends, not counting piers, port yards, the lookout, tracks and the airport road                                                                                                         | 5–15% of junctions, only in suburbs                                | 1      |
| Roads  | Junction angles                                                                                                                                                                             | None under 30°                                                     | 1      |
| Roads  | Chase loops: use an avenue or bigger, enclose at least 4 blocks, offer 2 or more exits                                                                                                      | At least 2 touching every city district                            | 3      |
| Roads  | Seconds between junctions at 15 m/s, median per zone. GTA downtown: 6–11 s                                                                                                                  | City 7–13 s, suburbs 8–19 s, industry 14–27 s                      | 3      |
| Roads  | Walking alleys: count by section 1, open at both ends                                                                                                                                       | 90% of alleys                                                      | 2      |
| Roads  | Long straights, 600 m or more on an avenue or bigger                                                                                                                                        | At least 3 per island                                              | 1      |
| Roads  | Dead zones in built zones; a drivable yard counts as road                                                                                                                                   | < 3% of land over 150 m from a road                                | 2      |
| Roads  | Dead zones in parks, port, airport and countryside                                                                                                                                          | < 3% over 400 m from a road, track, path or runway                 | 1      |
| Roads  | Variety: Boeing's orientation order (0 = no order, 1 = one grid)                                                                                                                            | Below 0.4 per island                                               | 2      |
| Lots   | Slivers (under 40% of the zone's median area)                                                                                                                                               | 0 after repair                                                     | 1      |
| Lots   | Footprint repetition, per zone per island                                                                                                                                                   | Top template < 25%; no 3 identical in a row                        | 2      |
| Places | Landmarks: one per district, ≥ 500 m apart. "Visible" = the plot touches an avenue, the coast or open ground, and the building is twice as high as its neighbours or has a shape of its own | 90% of districts                                                   | 1      |
| Places | Banking distance (section 8)                                                                                                                                                                | 90% of city streets                                                | 3      |
| Places | Transit coverage (section 7)                                                                                                                                                                | 90% of city land                                                   | 2      |
| Places | Park access. 600 m, not the study's 400 m, because our lots are 3x                                                                                                                          | > 80% of homes within 600 m of a park                              | 1      |
| Visit  | Earning spots per km² of city, each island against the hub (section 5)                                                                                                                      | At least 90%                                                       | 3      |
| Visit  | Drive from the hub's downtown to each special                                                                                                                                               | At most 6 min                                                      | 2      |
| Play   | Jumps (section 4)                                                                                                                                                                           | 70% in the city, every landing clear                               | 2      |
| Play   | Ways out within 500 m of every bridge head, by car                                                                                                                                          | At least 2 roads of avenue size or the channel, besides the bridge | 2      |

**Tests of the generator**, not of one map: the same seed gives the same map on
every device, and the time budget of section 10 holds.

**Test in play:** the share of team time per island over a run. If one gets
under half its fair share, its special or its distance is wrong. (proposed)

## 12. Random per-map parameters

Drawn from the seed in step 1 of section 10, in this order, so every run feels
different. The lobby settings are not random: island count, difficulty, seed,
police strength (decision 52) and banking spot density (decision 114). The
generator takes the banking density as an input.

| Parameter                 | Per      | Values (weights proposed)                                                                                                                        | Decided by |
| ------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| Transit mix               | Map      | Trams, express, metro: any non-empty mix of 1, 2 or all 3 (7 options, equal weight)                                                              | 86         |
| Arrangement               | Map      | Which two islands are linked neighbours (4 islands)                                                                                              | proposed   |
| Island size               | Island   | Hub 5–7 km first, then the others 3.5–5 km within the limits of the Scale section                                                                | 138        |
| Hilliness                 | Island   | None (all city) 15%, one hill 35%, hill wedge 30%, mostly hilly 12%, mostly rural 8%. Hub: none 20%, one hill 45%, hill wedge 35%                | 88, 134    |
| Countryside share         | Island   | Follows hilliness: 0%, ~5%, 10–15%, 25–40%, 40–50% of land                                                                                       | 88         |
| Signature                 | Island   | From the allowed list below; no repeats on a map                                                                                                 | proposed   |
| Island shape              | Island   | 3–6 lobes, elongation by the Scale section, rotation any that keeps the straits                                                                  | proposed   |
| Sides                     | Island   | Working and leisure side by section 5. Hills on any other outer edge. The rich side leans to the leisure coast or to the hills, drawn separately | proposed   |
| Highway skeleton          | Island   | One of 5 (section 4), equal weight, no repeats on a map                                                                                          | 136        |
| Bay, river, channel route | Island   | One of 3 each (sections 2 and 3), equal weight                                                                                                   | 89, 136    |
| Island special            | Island   | One of 6 (section 5), no repeats; the hub always has the airport                                                                                 | proposed   |
| Canal pocket              | Island   | Present on 1–2 islands per map, always on a "watery" island                                                                                      | proposed   |
| Lake                      | Island   | Only when hilliness is mostly hilly or mostly rural                                                                                              | proposed   |
| Small town                | Island   | One in the countryside when the share is 25% or more                                                                                             | proposed   |
| District themes           | District | From the deck of 20, by zone (section 1)                                                                                                         | 136        |

**Hilliness levels** (decision 88). All levels keep the decision 44 zones.

| Level        | What the island looks like                                                                                               | Allowed signatures (proposed) |
| ------------ | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| None         | All city: suburbs reach the coast all round; flat; no cliffs.                                                            | Tight, long and flat, watery  |
| One hill     | A single hill with a lookout and winding roads, in a park or at the edge of the suburbs.                                 | Tight, long and flat, watery  |
| Hill wedge   | One edge sector of hills: cliffs to the sea, villas, dirt tracks.                                                        | Tight, hilly, watery          |
| Mostly hilly | A large range over a third of the island, a dam lake, tunnels on the highways, the city on the flat part. Never the hub. | Hilly, watery                 |
| Mostly rural | Farms, forest and hills over up to half the island, a small town and the lake; the city stays compact. Never the hub.    | Long and flat, hilly, watery  |

For signatures and skeletons, serve the island with the fewest free choices
first. If no set without repeats exists (for example 4 islands without hills),
redraw the size and hilliness of the last island, then the one before it, and
so on, until one exists.
