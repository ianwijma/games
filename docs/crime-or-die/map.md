# Crime or Die: the map recipe

What every generated map must contain, how it is laid out, and how to judge a
result. Design level only. It is concrete enough for the map generator
prototype (decision 85), which starts only when the owner says so. The rules
come from [map-study.md](map-study.md). Decided points carry their number from
[decisions.md](decisions.md). Everything else is **(proposed)**, and every
number is a starting range to tune by playing.

## Fixed by decisions

| #      | Rule                                                                                                |
| ------ | --------------------------------------------------------------------------------------------------- |
| 9, 46  | Islands are generated at the start of each run from the seed. Same map every day, new spawns.       |
| 12, 35 | Straight top-down. Buildings at 3x the R2 lot size; players, cars and trams keep their size.        |
| 28     | Big buildings line real streets. Entering buildings comes later, so plan doors now.                 |
| 36, 52 | 1 to 4 islands linked by bridges. A lobby setting, locked for the run.                              |
| 37     | Not a grid: varied building shapes, districts, parks, bridges.                                      |
| 38, 81 | Ramps and jumps; $20 per 0.5 s of airtime plus one combo step.                                      |
| 40     | The quota does not grow with island count.                                                         |
| 42     | Police can block bridges from heat 3.                                                              |
| 44     | Every island: a city centre in the middle, suburbs around it, parks, docks and industry on the edge. |
| 45     | Islands about 5 × 5 to 7.5 × 7.5 km. Longer water gaps and bridges.                                 |
| 47     | Layout inspired by the big crime-game maps; nothing copied.                                        |
| 55     | Each morning the team votes on one safehouse to start from.                                         |
| 61     | One chop shop per island.                                                                           |
| 86     | Transit: street trams, an elevated express and an underground metro. Each map picks one, two or all three at random. |
| 87     | The hub island is about 7.5 km and holds downtown and the airport; other islands are 5 to 6 km.     |
| 88     | Countryside and hills vary at random per island: none, one hill, up to mostly hilly or rural. Decision 44 zones always stay. |
| 89     | Inland water: a river for boats and a concrete storm channel cars drive in to lose police.          |
| 90     | In the water you swim slowly to shore. A car sinks and is lost.                                     |
| 91     | One airport per map, on the hub island. The runway raises heat.                                     |
| 98     | Transit stops refuse players at heat 3 or more.                                                     |
| 114    | Banking spot density is a lobby setting. Default 4–6 per 5–6 km island, 8–12 on the hub.            |
| 111    | The hub is the biggest island, in the centre, with the main downtown and the airport. Other islands have smaller centres. A 5–6 km island has 1 safehouse and 4–6 banking spots; the hub has 2 safehouses. |

## Scale

A GTA city island is 1.5–2.5 km with downtown blocks of 80–220 m (measured).
Our lots are 3x, so our blocks are about twice as long. A 5 km island then holds
about as many blocks across as a GTA island (map-study section 1). Street
widths stay car-sized, because cars do not grow. (proposed)

| Measure               | GTA (measured)       | Ours (proposed)                                   |
| --------------------- | -------------------- | ------------------------------------------------- |
| Island                | 1.5–2.5 km           | Hub ~7.5 km, others 5–6 km (decisions 45, 87)     |
| Strait                | 400–900 m            | 1–2 km                                            |
| Big bridge            | 400–760 m            | 1.2–2.2 km                                        |
| Downtown block        | 80–220 m             | 150–250 m (2–4 buildings a side)                  |
| Residential block     | 90–185 m             | 200–320 m                                         |
| Industrial block      | 150–400 m            | 300–600 m                                         |
| Street / avenue / boulevard / highway width | 8–13 / 13–18 / 26–32 / 20–25 m | Same: 10–13 / 16–20 / 26–32 / 22–25 m; alleys 6–8 m |

## 1. One island: zones (proposed)

Zoning follows multiple nuclei (map-study section 6). The CBD sits in the
middle (decision 44). The port, the bridge heads, the airport and the hill town
are secondary nuclei. Wealth runs by direction, and rings set only density and
height.

| Zone                 | Where                                                                    | Share of land | Street pattern                                | Height (storeys)       |
| -------------------- | ------------------------------------------------------------------------ | ------------- | --------------------------------------------- | ---------------------- |
| Downtown (CBD)       | Middle, 1.2–1.8 km across, inside the highway loop                       | 6–8%          | Irregular grid with 2–3 diagonal avenues      | 15–60, landmark tower  |
| Old waterfront       | Where the harbour bay reaches toward the CBD, within 1–1.5 km of its edge | 2–3%         | Short organic streets, quays                  | 3–8                    |
| Inner ring, rich side | Toward the leisure coast and the hills, on higher ground                | 6–8%          | Regular grid, wide avenues                    | 4–10                   |
| Inner ring, poor side | Toward the port, on low ground                                          | 8–10%         | Tight regular grid, alleys                    | 3–6                    |
| Suburbs              | Out to the outer edge, between the other zones                           | 25–32%        | Curving streets, crescents, cul-de-sacs       | 1–2                    |
| Parks                | One central park beside the CBD (1.5–3%), linear parks on river and coast, small parks | 6–8% | Paths, ponds, ramps                | —                      |
| Industry and port    | The working coast, around the sheltered bay, on flat low ground          | 10–12%        | Huge lots, yards, rail spurs                  | 1–3, big footprints    |
| Leisure coast        | The opposite, most exposed coast                                         | 4–6%          | Beach road, pier, marina, canal pocket        | 2–6                    |
| Hills and countryside | Random per island (decision 88, see section 12): from none to most of the outer ring, upwind, away from the CBD | 0–50%  | Winding roads, dirt tracks                    | 1–2, villas, farms     |
| Airport              | Hub island only (decision 91): a flat coastal corner or peninsula        | 6–9% of the hub | Fenced, one access road                     | 1–3                    |

When countryside takes a large share, the other zones shrink in proportion, but
every decision 44 zone stays present: a centre, suburbs, parks and docks.

Each island has 10–16 districts of 0.25–1.5 km², each with one landmark. The
landmarks are visible from above, at least 600 m apart, on high or open
ground. Examples: a tallest tower, a big wheel on the pier, port cranes, a
lighthouse, a stadium, a hilltop lookout, a dam.

Each island gets one **signature feel** (map-study pattern 10). Signatures are
drawn so islands differ: **tight** (more alleys, smaller blocks), **long and
flat** (a coastal trunk highway, long straights), **hilly** (a bigger hill
wedge, crest jumps) or **watery** (canals, islets, a wide river).

### Island zoning sketch (for the designer)

One 5 km island, north up, not to scale. The working coast faces the strait to
the next island.

```
        ~  ~  ~  ~  ~  ~  ~  ~  ~  ~  ~  ~  ~  ~  ~  ~  ~
     ~  B  B  B pier B  B  r  r  r  r  s  s  ^  ^  ~  ~  ~
   ~  m  B  r  r  r  P  P  r  r  s  s  s  ^  ^  ^ (L) ~  ~
   ~  m  m  r  r  s  P  P  s  s  s  s  f  ^  ^  ^  ^  ~
   ~  ~  r  s  s  =  =  =  =  =  =  =  s  f  ^  ^  ^  ~
   ~  ~  s  s  s  =  D  D  D  D  D  =  s  c  c  ^  ^  ~
   ~  ~  s  s  =  =  D  D  P  D  D  =  =  c  f  ^  ~  ~
   ~  ~  s  s  s  =  D  D  D  D  c  =  s  s  s  f  ~  ~
   ~  ~  s  s  s  =  =  =  w  c  =  =  s  s  s  s  ~  ~
   ~  A  A  s  p  p  p  w  w  p  p  I  I  I  s  s  ~  ~
   ~  A  A  A  p  p  ~  ~  ~  I  I  I  K  K  s  ~  ~
   ~  A  A  A  ~  K  K  ~  ~  K  K  K  K  ~  ~  ~
     ~  ~  ~  ~  ~  ~  ~  #  ~  ~  ~  #  ~  ~  ~
                      to the next island

 D downtown  w old waterfront  r rich  p poor dense  s suburbs  P park  B beach
 m marina and canal islets  K port  I industry  A airport  ^ hills  f forest
 (L) lookout  c river  = highway loop and spokes  # bridges  ~ water (the bay cuts in toward downtown)
```

## 2. Coast and terrain (proposed)

| Element         | Rule                                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------------- |
| Shape           | A rounded mass of 3–6 lobes, elongation up to 1.5:1, coast moved by noise a few hundred metres at most. |
| Jaggedness      | Perimeter / convex hull perimeter 1.3–1.8: smooth with bays, like III and V. Never fractal like the VI keys. |
| Harbour bay     | Carved on the working side. Mouth 300–800 m, sheltered (enclosure > 0.6). It reaches within 1–1.5 km of the CBD edge. |
| Quays           | Flat strip 100–300 m deep along the bay; 3–6 comb piers 150–300 m long; 1–2 km of working quay.      |
| Beach           | On the most exposed coast: 1.5–3 km long, 80–200 m of sand.                                          |
| Cliffs          | Where hills meet the sea: 0–30% of the coast, by hilliness.                                          |
| Hills           | Set by the hilliness parameter (section 12). Never downtown. They rise gently from the suburbs; cliffs at the sea. |
| Islets          | 2–4 per map, on purpose, each one pocket (a mansion, a lighthouse, a fort). No stray islets under 0.05 km². |

**Height seen from above** (top-down pseudo-3D, design level):

- Drop shadows grow with height: buildings, bridges, raised highways and cars in the air.
- Contour shading: each step of ground height is a little lighter, with a darker edge line.
- Cliffs and hill faces lean outward from the screen centre, like buildings (decision 12).
- Crests get a light highlight, so a jump reads before you hit it.

## 3. Water (proposed)

Boats are in v1 (decision 24), so water must give real routes. The river and
the storm channel are decided (decision 89); the layout is proposed.

| Feature        | Rule                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| River          | One boatable river per island, from the hills (or from inland on a flat island), passing within 500 m of the CBD, out into the harbour bay. 60–120 m wide. A low bridge on every arterial (every 400–700 m), so boats pass under and cars cross. Linear park on one bank. |
| Storm channel  | One dry concrete channel, 40–80 m wide, below street level, from the hills through the poor ring and industry to the port. It passes under the highway loop. Ramps in and out every ~1 km. The best chase lane (study rule 6). |
| Canal pocket   | On the leisure coast: 3–8 small islets with jetties, channels 30–60 m wide, footbridges and low road bridges.   |
| Lake           | A dam lake in the hills when hilliness is "mostly hilly" or "mostly rural" (section 12).                                 |
| Boat routes    | Round the coast, up the river, through the canals, across the straits. Every island has a safehouse with a water door. |
| Police         | Patrol boats from heat 2, fewer than cars.                                                                     |
| In the water   | You swim slowly to shore; a car sinks and is lost (decision 90). No shooting while swimming; climb out at steps or beaches. (details proposed) |

## 4. Roads (proposed)

| Class     | Spacing                                    | Width     | Min curve radius | Feel                                                     |
| --------- | ------------------------------------------ | --------- | ---------------- | -------------------------------------------------------- |
| Highway   | Loop + spokes, exits every 0.8–1.2 km      | 22–25 m   | 150 m            | Fast, no people; elevated over the core                  |
| Boulevard | 2–3 diagonals through the CBD, coastal road | 26–32 m  | 100 m            | Long straights, medians                                  |
| Avenue    | Every 600–1000 m (every 3–5 blocks)        | 16–20 m   | 60 m             | Main district roads, 4 lanes                             |
| Street    | Every block (150–600 m by zone)            | 10–13 m   | 20 m             | Turns and shortcuts                                      |
| Alley     | Through big blocks in the core and poor ring | 6–8 m   | 10 m             | Lose the police; bikes and foot                          |
| Dirt track | Hill wedge, beach, park                   | 5–7 m     | 15 m             | Off-road, jumps                                          |

**Highways.** At most two patterns per island (study rule 4).

- A **loop** round downtown, 1–1.3 km from the centre. It is elevated over the core and has 2–3-level interchanges at its corners.
- **Spokes** from the loop to every crossing, the port, the airport and the hills or countryside.
- On a "long and flat" island, a **coastal trunk** on the leisure coast replaces some spokes.
- Hill roads wind 1.2–1.5x the straight line.
- Tunnels go only where a spoke meets the hills.

**Street texture.** Streets follow the coast, the river banks and the highway
lines. Downtown adds a radial pull. Each zone uses its own street era (see
section 1), so the map is never one grid.

**Jumps.** 15–30 per island, about 70% in the city:

- Where: piers, channel banks, port ramps, the runway ends, interchange gaps, garage roofs, construction sites, crests.
- Each sits on a straight of at least 120 m, at least 60 m from a junction.
- Pay: decisions 38 and 81.

## 5. Many islands (proposed)

| Islands | Arrangement                                                                | Links                                  |
| ------- | -------------------------------------------------------------------------- | -------------------------------------- |
| 1       | One island, open sea all round                                             | —                                      |
| 2       | Side by side; the working coasts face each other across the strait        | 2 crossings                            |
| 3       | Hub and spokes: the hub island links to both                               | 2 crossings per hub link               |
| 4       | Hub and 3 spokes, plus one link between two spokes, so a loop exists       | 2 per hub link, 1 on the spoke link    |

| Point         | Rule                                                                                         |
| ------------- | -------------------------------------------------------------------------------------------- |
| Sizes         | The hub is the biggest island (~7.5 km), in the centre of the arrangement, with the main downtown and the airport. Spoke islands are 5–6 km with smaller centres: a CBD of 0.8–1.2 km, heights capped at about half the hub's (decisions 87, 111; numbers proposed). With one island, it is the hub. |
| Straits       | 1–2 km. Islets in the strait can carry a bridge pier.                                        |
| Crossings     | Two of different kinds per link: a highway suspension bridge on the CBD axis at the narrowest point, plus a lift bridge carrying the express rail, or a tunnel. |
| Bridge heads  | Become small nuclei: a petrol stop, a store, a banking spot.                                 |
| Police        | From heat 3 they block the crossing ahead (decision 42). The other crossing and boats stay as escapes. |
| Signatures    | No two islands share a signature.                                                            |

## 6. Airport (decision 91; layout proposed)

| Point      | Rule                                                                                                      |
| ---------- | --------------------------------------------------------------------------------------------------------- |
| Count      | One per map, on the hub island (decision 91).                                                             |
| Where      | A flat coastal corner or peninsula, away from the hills, not next to downtown.                       |
| Size       | 1.2–1.7 km long; 2 runways in an L or parallel; one points at the sea.                                    |
| Access     | One highway spur, a service gate, an express station.                                                     |
| Fence      | Fenced. The runway raises heat (decision 91): heat 2 at once. (level proposed)                           |
| Play       | The longest straights on the map, baggage-ramp jumps, parked planes as a big wreck set piece. No flying in v1. |

## 7. Transit (decision 86; layouts proposed)

The game supports three systems. Each map picks a random mix: one, two or all
three (decision 86, parameter in section 12). Every system works as fast travel
(decision 8): from any stop, ride to any stop on any network the map has. The
ride takes 5–20 s and heat freezes (decision 84). Stops refuse players at heat 3
or more (decision 98).

| System             | Layout (proposed)                                                                                    | Seen from above        |
| ------------------ | ---------------------------------------------------------------------------------------------------- | ---------------------- |
| Street trams       | 2–4 lines per island on avenues through the CBD, inner ring and suburbs. Stops every 400–500 m. Trams run in the world and flatten cars. | Yes |
| Elevated express   | A viaduct in the highway median and over the lift bridges. Stops every 1–1.5 km at the CBD, port, airport, beach, hills and every bridge head: about 6–8 per island. | Yes, casts a shadow |
| Underground metro  | 1–3 radial lines per island from the CBD to the nuclei and, through tunnels, to other islands. Stops every 0.8–1.5 km. Street entrances with stairs and a lit sign. | Entrances only |

| Rule                  | Design (proposed)                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| Coverage              | Whatever the mix, every district has a stop within ~800 m, and every island links to the hub by at least one system. With trams only, the trams add one line over each crossing. |
| Airport               | The airport always gets a stop on the fastest system in the mix.                                           |
| Metro view            | Underground needs a layer switch: roofs and streets fade and the tunnel shows. It is the same view the building interiors need (decision 28). |
| Metro and police      | Police lose sight underground, like the search circle (decision 58); they follow only if they saw you go in. Tunnels are walkable on foot. |
| Metro risk            | The study's warning: a metro with few stops feels useless. Keep the stop spacing above, never a cutscene ride. |

## 8. Places and services (proposed)

| Place             | Rule                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------- |
| Banking spots     | Count set by the lobby's banking density (decision 114); default 4–6 on a 5–6 km island, 8–12 on the hub (decisions 111, 114). Spread so no street is more than ~1.2 km from one; denser in the CBD and nuclei, one at each bridge head (proposed). |
| Safehouses        | 1 on a 5–6 km island, 2 on the hub (decision 111). Each has a water door, so boats can bank and bought boats wait there (decision 109; door proposed). |
| Chop shop         | One per island, in industry (decision 61).                                               |
| Respray           | Two per island, one near a highway exit.                                                 |
| Hospital, police  | One each per ~3 km of city; at least one each per island.                                |
| Stores            | Along avenues and in nuclei; more in the CBD.                                            |
| Doors             | Every lot stores a street-facing door point now, for interiors later (decision 28).      |
| Start             | The team votes on one safehouse each morning (decision 55).                              |

## 9. Travel times (proposed)

Speeds: walk ~4 m/s, sprint ~7 m/s (decision 39), car in town ~15 m/s, car on a
highway ~35 m/s, boat ~20 m/s.

| Trip (5 km island)                     | Car, streets | Car, highway | Boat                    | Express   |
| -------------------------------------- | ------------ | ------------ | ----------------------- | --------- |
| Downtown to any coast                  | ~3 min       | ~1.5 min     | —                       | ~30 s     |
| Edge to edge                           | ~5.5 min     | ~3 min       | ~5 min round the coast  | ~40 s     |
| Downtown to the next island's downtown | —            | ~4 min       | ~3 min                  | ~45 s     |
| To the nearest banking spot            | ~30 s in the CBD, up to ~1.5 min elsewhere | — | —                  | —         |

A 15-minute day (decision 16) covers one or two districts well. The rest of the
map is for other days and for escapes. On 7.5 km islands, add ~50%.

## 10. Generation order (design level, proposed)

Each stage has its own seed stream, so changing one stage does not shift the
others. Store the generator version with the run.

1. **Plan:** draw the random parameters of section 12 (transit mix, hilliness, signatures, shapes, sides), then sizes, the hub, the strait widths and the bridge anchors.
2. **Coast:** lobes, then noise, then smoothing, then carve the harbour bay and keep the bridge anchors. Remove stray islets.
3. **Terrain:** hills and countryside by the hilliness parameter, light erosion, the dam lake if any.
4. **Water:** the river from the hills through the city to the bay, the storm channel, the canal pocket. Classify the coast as beach, cliff, quay or marsh.
5. **Nuclei:** the CBD, old waterfront, port, airport, bridge heads and hill town.
6. **Highways:** the loop, the spokes, an optional coastal trunk, the crossings.
7. **Avenues and streets:** follow the coast, river and highway lines. Use the street era per zone, then alleys. Clean up junctions and add loops.
8. **Districts:** 10–16 per island from the zone fields. Name them and pick a landmark for each.
9. **Lots and buildings:** split the blocks into lots with a street front, repair slivers, pick footprints by zone, set heights from the zone and land value.
10. **Parks, transit, places:** reserve parks first, then the lines and stops of the transit mix (section 7), then banking spots, safehouses, shops and services.
11. **Jumps** on the places listed in section 4.
12. **Score** (section 11). On a failure, repair locally or move to the next seed variant. Cap retries at 5–10, all within a few seconds.

## 11. Good-map checklist (scored automatically, proposed)

| Area     | Check                                                                                      | Target                                   |
| -------- | ------------------------------------------------------------------------------------------ | ---------------------------------------- |
| Land     | Island count and size                                                                      | As set; 5–7.5 km                         |
| Land     | Coast jaggedness (perimeter / hull perimeter)                                               | 1.3–1.8                                  |
| Land     | Harbour present on the working side                                                         | Mouth 300–800 m, enclosure > 0.6         |
| Land     | Strait width                                                                               | 1–2 km                                   |
| Water    | River reaches the sea and passes within 500 m of the CBD                                    | Yes                                      |
| Zones    | Every zone from decision 44 present; shares within section 1 ranges                         | Balance error < 0.05                     |
| Zones    | Rich side faces the leisure coast or hills; industry on the working coast                   | Yes                                      |
| Roads    | One connected network per island; islands joined twice (once on the spoke link)            | Yes                                      |
| Roads    | Detour ratio (road distance / straight distance)                                            | 1.15–1.4                                 |
| Roads    | Dead-end share                                                                             | 5–15%, cul-de-sacs only in suburbs       |
| Roads    | Junction angles                                                                            | None under 30°                           |
| Roads    | Chase loops per district                                                                   | At least 3 loops of 600 m–2 km           |
| Roads    | Straight runs                                                                              | Some ≥ 150 m per district                |
| Roads    | Dead zones                                                                                 | < 3% of land more than 150 m from a road |
| Roads    | Variety: street orientation spread                                                          | Not a single grid                        |
| Lots     | Landlocked lots and slivers                                                                | 0 after repair                           |
| Lots     | Footprint repetition                                                                       | Top template < 25%; no 3 identical in a row |
| Places   | Landmarks                                                                                  | One per district, ≥ 600 m apart, visible |
| Places   | Banking coverage                                                                           | Section 8 targets                        |
| Places   | Park access                                                                                | > 80% of homes within 600 m of a park    |
| Play     | Jumps per island                                                                           | 15–30, 70% in the city                   |
| Play     | Escape options from every bridge head                                                       | At least 2 (another crossing, water, the channel) |
| Run      | Same seed gives the same map on every device                                               | Yes                                      |
| Run      | Generation time                                                                            | A few seconds                            |

## 12. Random per-map parameters

Drawn from the seed in step 1 of section 10, so every run feels different. The
lobby settings are not random: island count, difficulty, seed, police strength
(decision 52) and banking spot density (decision 114). The generator takes the
banking density as an input: default 4–6 spots per 5–6 km island and 8–12 on
the hub. No owner questions remain open.

| Parameter         | Per    | Values (weights proposed)                                                                 | Decided by |
| ----------------- | ------ | ----------------------------------------------------------------------------------------- | ---------- |
| Transit mix       | Map    | Trams, express, metro: any non-empty mix of 1, 2 or all 3 (7 options, equal weight)        | 86         |
| Hilliness         | Island | None (all city) 15%, one hill 35%, hill wedge 30%, mostly hilly 12%, mostly rural 8%       | 88         |
| Countryside share | Island | Follows hilliness: 0%, ~5%, 10–15%, 25–40%, 40–50% of land                                 | 88         |
| Signature         | Island | Tight, long and flat, hilly, watery; no repeats on a map (hilly only if hilliness allows)  | proposed   |
| Island shape      | Island | 3–6 lobes, elongation 1–1.5, rotation any                                                  | proposed   |
| Sides             | Island | Working, leisure and hills sides placed around the coast; working side faces the hub        | proposed   |
| Highway patterns  | Island | Loop + spokes always; coastal trunk added on "long and flat" islands                        | proposed   |
| River path        | Island | From the hills (or from inland if no hills) past the CBD to the bay                         | 89         |
| Canal pocket      | Island | Present on 1–2 islands per map, always on a "watery" island                                 | proposed   |
| Lake              | Island | Only when hilliness is mostly hilly or mostly rural                                         | proposed   |
| Small town        | Island | One in the countryside when the share is 25% or more                                        | proposed   |
| Arrangement       | Map    | Which spoke islands get the extra spoke-to-spoke link (4 islands)                           | proposed   |

**Hilliness levels** (decision 88). All levels keep the decision 44 zones.

| Level        | What the island looks like                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------ |
| None         | All city: suburbs reach the coast all round; flat; no cliffs.                                           |
| One hill     | A single hill with a lookout and winding roads, in a park or at the edge of the suburbs.                |
| Hill wedge   | One edge sector of hills: cliffs to the sea, villas, dirt tracks.                                       |
| Mostly hilly | A large range over a third of the island, a dam lake, tunnels on the spokes, the city on the flat part. |
| Mostly rural | Farms, forest and hills over up to half the island, a small town and the lake; the city stays compact.  |
