# Train stations and tram stops

Study for the map generator, 2026-12-23. **V** = read or measured on a source.
**S** = seen only in a search extract, not on the page itself. **I** = inferred,
calculated or from memory. **OSM** = measured here on OpenStreetMap, good to
about half a metre. Adds to [22](22-metro-and-elevated.md) and
[23](23-trams-and-buses.md). Part A is trains, B trams, C plans to draw.

## What makes it look real

**Trains**

1. Tracks lie in pairs about 4 m apart, with an island platform between the pairs: track, platform, track, track, platform, track (V).
2. A platform is long and thin: mostly 250 to 490 m by 6 to 13 m (V).
3. One underpass or footbridge crosses **all** tracks, and every island has its own stairs to it (V).
4. Stairs lie in the middle of the island, along the track, with 2.5 m of floor left on both sides (V).
5. Outside the platforms the tracks join over 250 to 700 m of switches (V).
6. The building stands on the city side, buses and taxis at the door. The back has a small entrance (V, I).

**Trams**

7. A stop is a pair of low slabs right against the rails, as long as the tram, 2 to 3.5 m wide (V).
8. The end of the platform is a ramp, and the crossing is 5 to 12 m further (V).
9. The road pays for the stop: a lane ends, bends, rises or waits (V).
10. One city uses 3 or 4 stop types, chosen by the width of the road (V, I).

# Part A. Train stations

## Types

| Type                 | Looks like                                                              | Real examples                               | Mark |
| -------------------- | ----------------------------------------------------------------------- | ------------------------------------------- | ---- |
| Suburban stop        | 2 tracks, 2 side platforms, a shelter each, a level crossing at the end | Netherlands, UK, France                     | I    |
| One island           | Tracks spread round one platform, one stair or bridge                   | S-Bahn lines in Germany                     | I    |
| Town station         | House platform at the building, then 1 to 3 islands                     | Winterthur, Győr                            | V, I |
| Big through station  | 4 or 5 islands, 8 to 10 tracks, 1 to 3 underpasses                      | Bruges, Rennes, Leuven, Strasbourg          | V    |
| Hall over the tracks | A wide deck over all tracks, shops on it, stairs down                   | Utrecht; as a bridge: Reading, Basel        | V, I |
| Elevated             | On a bank or arches, hall and shops below                               | Berlin Stadtbahn, Haarlem, Vienna           | S, V |
| Terminus             | Tracks end at buffers, one cross platform joins all                     | Budapest Keleti, Paris Est, Leipzig, Venice | V, S |

Extras: a **bay** is a dead-end track cut into the end of a platform (V). Haarlem has its hall **on** a 26 m wide island (V).

## Measured stations (OSM, V)

"Pair" = two tracks with no platform between. "Across" = track to track with an island between.

| Station        | Platform tracks     | Platform length | Island width     | Pair       | Across       | First to last track |
| -------------- | ------------------- | --------------- | ---------------- | ---------- | ------------ | ------------------- |
| Bruges, BE     | 10, 5 islands       | 349 to 459      | 7.1 to 9.5       | 3.7 to 4.1 | 10.7 to 13.1 | 76 m                |
| Leuven, BE     | 8, 4 islands        | 351 to 430      | 6.1 to 8.2       | 3.6 to 3.8 | 10.1 to 11.3 | 54 m                |
| Rennes, FR     | 10, 5 islands       | 255 to 488      | 6.4 to 8.5       | 3.8 to 4.0 | 10.0 to 11.5 | 70 m                |
| Strasbourg, FR | 9, side + 4 islands | 306 to 431      | 8.8 to 12.8      | 4.3 to 5.3 | 12.7 to 16.9 | 78 m                |
| Winterthur, CH | 7, side + 3 islands | 339 to 416      | 6.6 to 8.9       | 3.9 to 4.5 | 9.9 to 13.2  | 47 m                |
| Basel SBB, CH  | 14 or more          | 225 to 644      | 6.7 to 11.2      | 4.7 to 5.2 | about 12.3   | 135 m               |
| Göttingen, DE  | 4 islands           | 288 to 401      | 8.2 to 10.4      | 4.8        | 11.8 to 13.6 | 71 m                |
| Leiden, NL     | 6 + 2 without stop  | 303 to 378      | 7 to 12          | 4.7 to 5.9 | 11.4 to 15.7 | 68 m                |
| Reading, UK    | 9                   | 280 to 322      | 11 to 13, one 18 | 3.3 to 4.0 | 13.5 to 21   | 80 m                |
| York, UK       | curved              | 183 to 434      | 10 to 12         | 4.1        | 12 to 16     | 85 m                |
| Bologna, IT    | 12 or more          | 293 to 720      | 7.2 to 8.9       | 3.7 to 4.4 | 10.2 to 12.2 | 115 m or more       |

Vienna Hbf: 10 tracks, 5 islands of 12.5 m. Munich widened platforms of 5.4 to 6 m up to 10.2 m (S). Seville and Linz gave no usable outlines, Győr only one.

## Rules for sizes

| Thing                                  | Size                                                                                                                    | Mark |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---- |
| Side platform, least                   | UK 2.5 m, 3.0 with fast trains; Germany 2.75; Netherlands 3.2 (small) to 5.0 (big), beside stairs 6.5 to 8.5            | V    |
| Island, least                          | UK 4.0 m, 5.5 or 6.0 with fast trains; Netherlands average 6.4 to 10, beside stairs 9.5 to 12                           | V    |
| Free floor beside a stair, kiosk, wall | UK 2.5 m; Netherlands 2.4, or 3.2 if the thing is 10 to 20 m long; a lone column 2.0                                    | V    |
| Length                                 | Train + 5 m. Germany plans 210 m, Netherlands 340, long distance 400 to 420, EU 200 or 400. Longest in Germany 667      | V    |
| Track centre to platform edge          | Germany about 1.65 m; Netherlands 1.70                                                                                  | V, S |
| Pair of tracks, new lines              | EU 3.8 m (to 200 km/h), 4.0 (to 250), 4.5 (over 300); Netherlands 4.5                                                   | V, S |
| Height above the rail                  | EU 0.55 or 0.76 m (V). UK 0.915, Netherlands 0.76, France and Switzerland 0.55, Spain often 0.68, Italy mostly 0.25 (S) | V, S |
| Train                                  | Coach about 26 x 2.9 m. 4 coaches 105 m, 8 coaches 210 m                                                                | I    |

**First to last track, by number of tracks** (I: pairs 4.0, edge 1.65). Add 6 m for the edges and fences.

| Tracks          | 2   | 4   | 6   | 8   | 10  | 12  |
| --------------- | --- | --- | --- | --- | --- | --- |
| Islands of 8 m  | 11  | 27  | 42  | 57  | 73  | 88  |
| Islands of 10 m | 13  | 31  | 48  | 65  | 83  | 100 |

Two tracks with two side platforms of 3.5 m: 14.3 m over the platforms.

## Crossing the tracks

| Way                  | Size                                                                                                                                 | Mark |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| Underpass            | Germany at least 2.5 m wide, 2.8 high, 13 long under 2 tracks. UK advice 4.8 wide, 3.0 high                                          | V    |
| New busy ones        | Lenzburg 7 and 11 m; Winterthur 17.5 m (was 4.5), with a bike tunnel of 4 to 5.5 m                                                   | S    |
| Footbridge           | Germany at least 2.5 m wide, 5.7 to 7.9 m above the rail, 17 long over 2 tracks. UK deck 2.0 to 4.0, headroom 2.5, one span up to 20 | V    |
| Stair                | Width: Germany 2.4 m, UK at least 1.6, Netherlands 3.0 to 5.0. Steps at least 0.30 deep. 1.2 m flat at the top                       | V    |
| Hall over the tracks | A deck 20 to 80 m wide, stairs down at its edges                                                                                     | I    |
| On the level         | Still built on branch lines; not where trains pass over 160 km/h (Germany). France builds no new ones since 2011                     | V, S |

**Length of a stair from above** (I: steps 0.165 x 0.30 m, landings 1.5 m)

| From, to                                        | Rise  | Length                            |
| ----------------------------------------------- | ----- | --------------------------------- |
| Street to underpass (floor 4 m under the rails) | 4.0 m | 9 m                               |
| Underpass to platform                           | 4.8 m | 10 to 11 m (OSM: 11 to 13, V)     |
| Footbridge to platform                          | 5.7 m | 12 to 14 m (Reading: 17 to 21, V) |
| Footbridge to street                            | 6.5 m | 15 to 16 m                        |
| Hall under arches to platform                   | 6.8 m | 16 m                              |

**Where the stairs are** (OSM, V, escalators counted too; 0 and 1 = the ends of the platform)

- One group: Bruges at 0.32 to 0.41, Göttingen one group of 4 flights.
- Two groups: Leuven 0.23 to 0.30 and 0.60 to 0.69; Reading 0.48 to 0.54 and 0.62 to 0.78.
- Three or spread: Winterthur 0.28, 0.48, 0.61 to 0.73; Strasbourg 0.35 to 0.90; Bologna 0.25 to 0.75.
- Per island 2 to 5 flights, Bologna up to 13.
- **Rule (I):** one crossing for up to 4 tracks, at 0.35 to 0.5. Two from 6 tracks, at about 0.3 and 0.65.
- Stairs run along the track, never across: there is no room (I). From an underpass they climb both ways (V, I).
- The underpass starts in the hall and comes out at the back street, so everybody uses it (I).

## On the platform

| Thing                | Finding                                                                                                               | Mark |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- | ---- |
| Roof                 | New German standard about 51 m long. Older: Göttingen 203 to 364 x 11 to 12 m, Freiburg 289 to 316 x 5 to 9           | V    |
| One hall over all    | Leuven 206 x 71 m, Winterthur 193 x 56 m                                                                              | V    |
| Columns              | Often one row in the middle; old and newest roofs two rows (V). Every 8 to 12 m. At a stair the row splits in two (I) | V, I |
| Lamps, name signs    | Lamps every 20 m (V), names every 40 to 60 m, a clock near each stair (I)                                             | V, I |
| Shelter              | Glass box of 2 to 4 bays; a small stop has one in the middle                                                          | S    |
| Boards               | One display per platform edge, a screen with the order of the coaches, letters A, B, C, D every 50 m                  | V, S |
| Track numbers        | Every edge has its own, 1 at the building                                                                             | V    |
| Lines                | Ribbed white strip 0.3 m wide, 0.9 m from the edge (S). UK: yellow line at 1.5 m where trains pass over 160 km/h (V)  | V, S |
| Kiosk, lift, benches | In one line with the stairs, 2 to 4 m wide, never at the edge                                                         | I    |

**From above (I unless marked):** long pale strips, narrower grey or glass roofs, an open slot over every track.
Brown-grey ballast, sleepers every 0.6 m, two shiny lines 1.435 m apart. One wire per track; masts up to 65 to
80 m apart outside (S), 40 to 60 in stations, as portals over 2 to 6 tracks or on the islands. A signal 10 m past the train (V).

**Switches past the platforms (10 stations, OSM, V):** 18 to 119 on one side, Paris Est 218. Half of them lie within
120 to 630 m, three quarters within 230 to 800 m. Terminus: Keleti 304 and 498 m, Paris Est 392 and 559 m.
One switch is 33 or 42 m long (S). In the game: 150 m for a small station, 250 to 400 for a big one (I).

## Around the station

| Thing        | Finding (11 stations, OSM)                                                                                             | Mark |
| ------------ | ---------------------------------------------------------------------------------------------------------------------- | ---- |
| Building     | Leuven 83 x 20, Winterthur 115 x 24, Győr 115 x 27, Freiburg 211 x 40 m                                                | V    |
| Bus, taxi    | Nearest bus stop 6 to 63 m (middle 23), bus station 0 to 38 m at seven and about 100 at two, taxis 4 to 51 (middle 13) | V    |
| Tram         | Strasbourg 14 m; Freiburg 120 m, on the bridge over the tracks                                                         | V, I |
| Bicycles     | Leiden 12,800 places, Leuven 10,900, Winterthur 5,400, Bruges 4,400, York 1,300                                        | V    |
| Car park     | Nearest one 0 to 117 m away; UK: disabled parking within 50 m                                                          | V, S |
| Square, back | Square 40 to 100 m deep, hotel and snack bars round it. Back: one stair, bike racks, offices                           | I    |

| Line through the city      | Size                                                                                                           | Mark |
| -------------------------- | -------------------------------------------------------------------------------------------------------------- | ---- |
| Two tracks, fence to fence | On the ground 14 to 18 m; on a bank 5 m high 27 to 30; between walls 11 to 12                                  | I    |
| Viaduct                    | 2 tracks 9 to 11 m, 4 tracks 17 to 18                                                                          | I    |
| Arches                     | Berlin: 4 tracks, 8 km on brick, 731 arches, 597 let. Zurich 36 to 53 arches on 500 m. Vienna 50 to 80 m² each | S    |

| Crossings within 3 km (OSM, V) | Roads: one per | Road over / under / level | Paths: one per |
| ------------------------------ | -------------- | ------------------------- | -------------- |
| Winterthur                     | 740 m          | 3 / 5 / 2                 | 260 m          |
| Rennes                         | 610 m          | 9 / 8 / 0                 | 500 m          |
| Győr                           | 930 m          | 5 / 1 / 7                 | 810 m          |

So most small streets end at a fence. That is what makes a railway a border in a city (I).

## A main line on our islands

| Question                   | Answer                                                                                                                                                                                                                 | Mark |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Best real match            | **Portsea Island (Portsmouth): 24.5 km², 165,000 people, 4 stations**, one short rail bridge, one station at the harbour                                                                                               | V    |
| Bridge to the next island? | Yes, it is the reason to have the line. Venice: 4 tracks over the lagoon to a terminus. Rügen: 2.5 km of bank and bridges, one part opens for ships. But Hayling Island lost its line because the bridge cost too much | S    |
| How many stations          | Under 4 km: none or 1. 4 to 7 km: 1 main + 1 to 3 small, 1.2 to 2.5 km apart (I). Winterthur: 5 within 3.3 km (V)                                                                                                      | I, V |
| Main station               | At the edge of the old centre, 300 to 900 m from the CBD, between centre and industry or harbour                                                                                                                       | I    |
| Least curve                | EU 150 m for new lines, 300 m at a normal platform (V). Use 300 m (80 km/h), 190 at the slow end (I)                                                                                                                   | V, I |
| Slope                      | EU at most 3.5%, average 2.5% over 10 km, platforms 0.25%                                                                                                                                                              | V    |
| Ramp at 2.5%               | To +6: 240 m. To +8: 320 m. To +25: 1,000 m                                                                                                                                                                            | I    |

- A rail bridge at +25 eats the island. Use a **low bridge at +8 with a lifting span**, or a tunnel mouth (I).
- One line: bridge, harbour or industry, main station. It ends there, or goes on over a second bridge (I).
- Only on the hub and one or two neighbours (I).
- New in the generator (I): a strip of 16 m kept free **before** the streets, a street across every 500 to 900 m, a goods yard at the port.

# Part B. Tram stops

## Layouts from above

| Layout                    | What happens to the road                                                                        | Where                                                            | Mark |
| ------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ---- |
| 1. Side platforms         | Two slabs outside the tracks, cars pass beside them                                             | Melbourne, Strasbourg, Casablanca, Istanbul T1, Budapest 4/6     | V, I |
| 2. Island                 | Tracks spread round one slab. Needs doors on both sides, else the tracks must cross over        | Adelaide (7 of 19), Melbourne (9 of 124)                         | V    |
| 3. Staggered              | Each platform just past the crossing, on opposite sides of it                                   | Melbourne, Toronto St Clair                                      | V, I |
| 4. Cape or bulb           | The pavement grows out to the rail. The lane ends or joins the track, cars wait behind the tram | Zurich, Vienna, Berlin, Portland                                 | V, I |
| 5. From the road          | Nothing built. People wait on the pavement, cars must stop                                      | Melbourne (2 of 3 stops in 2011), Toronto, San Francisco, Lisbon | V    |
| 6. Raised road            | The lane rises to platform height, cars drive over it                                           | Vienna, Dresden, Melbourne                                       | V    |
| 7. Lights ("time island") | The tram turns a light red, people cross the lane. Often with 6                                 | Dresden, Vienna                                                  | V    |
| 8. Safety zone            | A thin refuge with a railing, sometimes 0.8 m wide                                              | Melbourne (1 of 3 in 2011), Hong Kong, Hiroshima                 | V, I |
| 9. Car-free street        | Pavement and platform are one, a little raised                                                  | Melbourne malls, Zurich, Amsterdam                               | V, I |
| 10. With buses            | Same slab, paved tracks, 50 to 75 m long                                                        | Vienna, Zurich, Strasbourg                                       | I    |
| 11. End of the line       | Loop, or a stub with a crossover. Melbourne prefers an island with 2 tracks                     | See 23                                                           | V    |
| 12. Interchange           | 3 or more platforms on a square, or a triangle                                                  | Széll Kálmán tér in Budapest, Königsplatz in Augsburg            | V, I |

## Measured stops (OSM, V)

Middle value, the middle half in brackets, in a box of about 3 x 3 km. "To crossing" = nearest platform end to nearest mapped crossing.

| City          | Platforms     | Length        | Side width       | Island | To crossing   |
| ------------- | ------------- | ------------- | ---------------- | ------ | ------------- |
| Melbourne     | 125           | 47 (33 to 63) | 2.6 (2.4 to 3.1) | 3.9    | 10 (7 to 14)  |
| Sydney        | 27            | 66 (35 to 67) | 3.2 (2.9 to 4.3) | -      | 22 (15 to 44) |
| Adelaide      | 19            | 44 (42 to 50) | 2.6 (2.5 to 2.8) | 3.5    | 12 (9 to 13)  |
| Budapest      | 23            | 43 (35 to 65) | -                | -      | 5 (3 to 21)   |
| Amsterdam     | 95            | 57 (36 to 65) | 2.5 (2.0 to 2.9) | 2.5    | 6 (4 to 9)    |
| Zurich        | 132           | 46 (42 to 51) | 4.3, few drawn   | 4.5    | 5 (3 to 8)    |
| Prague        | 73            | 59 (36 to 67) | 2.8 (2.1 to 3.6) | -      | 5 (3 to 11)   |
| Vienna        | 103           | 45 (39 to 69) | 2.5 (2.0 to 2.8) | 2.7    | 8 (5 to 11)   |
| Berlin        | 64            | 61 (59 to 62) | 2.3 (1.5 to 2.9) | 2.4    | 12 (8 to 24)  |
| Strasbourg    | 54            | 51 (46 to 57) | 3.4 (2.9 to 4.7) | -      | 11 (6 to 21)  |
| Lisbon        | only 2 mapped | 66            | 2.1              | -      | 26            |
| Istanbul      | 13            | 59 (57 to 74) | 3.0 (1.6 to 3.8) | 5.5    | 8 (4 to 12)   |
| Casablanca    | 8             | 68 (62 to 72) | 2.6 (2.1 to 3.3) | 4.3    | 34            |
| Portland      | 92            | 19 (15 to 56) | 2.8 (2.8 to 4.3) | 5.5    | 6 (4 to 9)    |
| Toronto       | 41            | 36 (30 to 43) | 2.5 (2.4 to 2.5) | -      | 7 (6 to 10)   |
| San Francisco | 20            | 36 (21 to 45) | 1.8 (1.8 to 2.1) | -      | 8 (5 to 14)   |
| Hong Kong     | 18            | 26 (21 to 28) | 2.2              | -      | 10 (6 to 36)  |
| Hiroshima     | 54            | 28 (25 to 39) | 1.5 (1.2 to 1.9) | -      | 6 (5 to 9)    |

## Rules for sizes

| Thing                  | Size                                                                                                         | Mark |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ | ---- |
| Side platform          | Melbourne 3.0 m or more x 33 m, 9 m ramp at one or both ends; French rule 3.0; Geneva 2.5 to 3.0             | V, S |
| Island                 | French rule 4.0 m                                                                                            | V    |
| Vienna                 | At least 2.3 m (cape) or 2.6 (island), with a shelter up to 3.45 (V). Length 37.5 m, or 75 for two trams (S) | V, S |
| Height above the rail  | Bremen area 0.25 m, Melbourne 0.29, Zurich airport line 0.30 with the edge 1.45 from the track centre        | V, S |
| Ramp                   | Melbourne at most 1 in 14; Bremen 6%, runs of 6 m, landing 1.5; US 1 in 12                                   | V, S |
| Raised road            | Tested ramps 1 in 12, 1 in 20, 1 in 24; 12 to 20 m long                                                      | V    |
| Lane beside a platform | Melbourne 3.6 m from platform to kerb (S). No parking 20 m round a stop, Germany 15 (V)                      | V, S |

- **Crossings:** one at both ends is normal in France (S). Melbourne: lights at one end, free crossing at the other (V). One lane: zebra. Two lanes: lights (I). Refuge at least 2.0 m deep (S).
- **Over the rails:** a gap of 3 to 4 m, paved flush, often without stripes (S, I). In a **Z crossing** two fences, 1.5 m or more apart, make you turn to face the tram (S).
- **Fences:** between the tracks where people would run across, a railing on the car side. In France hardly any (V, I).

## What stands at a stop

| Thing                  | Finding                                                                                                                                               | Mark |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Sign                   | Pole at the front end. Vienna: oval with a red rim, stop name on top, lines in red, small arms with the last stop. Germany: yellow disc, green rim, H | V    |
| Timetable, display     | A case with all stops and minutes to each. Display: line, last stop, minutes                                                                          | V    |
| Shelter, bench         | France, Spain: covers 30 to 60% of the platform (V). Elsewhere 1 or 2 short ones, back to the cars, map and bench inside (I)                          | V, I |
| Ticket machine         | One per pair of platforms in France and Spain (V). Lisbon, Hong Kong: pay on board (I)                                                                | V, I |
| Railing, tactile strip | Railing 1.0 to 1.1 m high on the car side. Strip 0.3 m wide along the edge                                                                            | V, I |
| Poles for the wire     | In the middle, behind the platform, or hooks on the houses                                                                                            | I    |

## What makes cities differ (I unless in a table above)

| City                   | Recognise it by                                                                                       |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| Melbourne              | Wide roads, grey platforms with steel railings, many stops with nothing at all                        |
| Budapest               | 4/6: 54 m long yellow trams (S) on a ring boulevard. 2: along the river wall, houses on one side only |
| Vienna, Zurich         | Red and white or blue and white, capes and raised lanes, trams and people on one square               |
| Amsterdam, Prague      | Thin islands in narrow streets; Prague with cobbles between the rails                                 |
| Lisbon                 | Tiny yellow trams, rails in cobbles, a sign on the wall, no platform                                  |
| Strasbourg             | Grass track, wide pale platforms, round glass shelters, few fences                                    |
| Istanbul T1            | Fences along the line, gates with turnstiles at the platform end                                      |
| Hong Kong, Hiroshima   | Very thin islands in the middle of a wide road, double-deck trams in Hong Kong                        |
| Toronto, San Francisco | Webs of wire, boarding from the road, thin concrete islands                                           |

**For our islands (I):** one style per island (tram colour, shelter, railing, paving). Then pick the layout per stop by road width.

# Part C. Plans to draw

Metres. `a` along the track, 0 = middle. `b` across, 0 = middle of the tracks, positive to the right when you look to +a. `z` = height,
street 0, rails 0. Stair `(a, b, z) to (a, b, z), w` = from, to, width. Right-hand traffic; mirror b for left-hand.

**Checked by a script:** in all 15 plans you can walk from the street to every platform, no platform lies on a track, stairs rise 0.4 to 0.55 per metre,
ramps at most 7%, and 2.4 m or more stays free beside every train stair. Not checked: on a real generated map. The sizes are game choices (I) within the ranges above.

## Six train stations

**The same in every plan:** platform edge 1.65 from the track centre, pairs 4.0 apart, platform z 0.8. White line 0.9 from the edge. Underpass floor z -4, 2.8 high.
Stair hole = stair + 0.2 wall each side, railing on three sides. Roof z 4.5, 0.5 inside the edge, columns every 9. Wire masts every 50, on islands or behind side platforms.
**Longer platforms:** move only the ends, never the stairs. Small 110 to 160, main 200 to 340.

| Station                     | Part              | Plan                                                                                                                                          |
| --------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Suburban stop**        | Tracks, platforms | Tracks b ±2. Platforms a -60..50, b ±(3.65..7.15). Ramp a 50..62 to z 0, path a 62..66                                                        |
| 2 tracks                    | Crossing          | Street over the rails: road a 69..80, pavements 66..69 and 80..83, four half barriers. You cross on its pavement                              |
|                             | On it, fences     | Shelter a -12..-6, b ±(5.6..7.0). No roof. Fences b ±9, and b 0 between the tracks, a -60..60                                                 |
|                             | Around            | Bike racks a 45..64, b 9..13. Car park a -20..40, b 10..28. Staggered version: one platform mirrored, a becomes 149 - a                       |
| **2. Island, footbridge**   | Tracks, platform  | Tracks b ±5.65, bending back to ±2 from a ±80 to ±165. Platform a -80..80, b -4..4                                                            |
| 2 tracks                    | Bridge            | Deck a -1.5..1.5, b -16.7..16.7, z 6.5                                                                                                        |
|                             | Stairs            | Island (1.5, 0, 6.5) to (15.5, 0, 0.8), w 2.4. Streets (1.5, 15.5, 6.5) to (17.5, 15.5, 0) and (-1.5, -15.5, 6.5) to (-17.5, -15.5, 0), w 2.4 |
|                             | Roof, fences      | Roof a -60..-9, b ±3.2. Shelter a 25..31. Fences b ±10, streets from b ±14                                                                    |
| **3. Town station**         | Tracks            | b -16.3, -12.3, 0, 4, 16.3. Switches a ±100 to ±300, down to the two at b 0 and 4                                                             |
| 5 tracks                    | Platforms         | House platform a -100..100, b -23.95..-17.95. Islands b -10.65..-1.65 and 5.65..14.65                                                         |
|                             | Building          | a -35..35, b -44..-24. Hall a -12..12. To platform 1: five steps (8, -25.5, 0) to (8, -24, 0.8), w 6, or lay the rails 0.8 lower              |
|                             | Underpass         | a -3..3, b -29..23, z -4. From the hall (0, -38, 0) to (0, -29, -4), w 5. At the back (0, 23, -4) to (0, 32, 0), w 5                          |
|                             | Stairs, islands   | (±3, b, -4) to (±14, b, 0.8), w 2.4, for b -6.15 and 10.15: four                                                                              |
|                             | Roofs             | Islands a -50..50. House platform a -35..35                                                                                                   |
|                             | Square, back      | Square b -104..-44: taxis a -45..-15, b -60..-50; buses a 20..80, b -90..-60; tram at b -100. Fence b 19.5, back street from b 32             |
| **4. On arches**            | Tracks, deck      | Tracks z 6, b ±2 and ±13.3. Deck a -85..85, b -16..16, then down to 17 wide within 120                                                        |
| 4 tracks                    | Platforms, hall   | Platforms a -80..80, b ±(3.65..11.65), z 6.8. Hall under the deck a -25..25, z 0, open to both streets, columns only                          |
|                             | Stairs            | (±4, b, 0) to (±20, b, 6.8), w 2.4, for b ±7.65: four                                                                                         |
|                             | Arches            | One every 10. Shops a 25..75 and -75..-25, 15 deep, doors on both sides: 20 shops. Steel bridge over a road at a 85..102, 4.5 free            |
|                             | Roofs, height     | Each platform a -40..40, or one glass hall a -60..60. As our raised level (+8): stairs end at ±24                                             |
| **5. Terminus**             | Tracks            | b ±6.15, ±10.15, ±22.45, ±26.45, buffers at a -93. Switches: 4 tracks at a 200, 2 at a 400                                                    |
| 8 tracks                    | Platforms         | a -96..104: b -4.5..4.5, ±(11.8..20.8), ±(28.1..34.1)                                                                                         |
|                             | Cross platform    | a -112..-96, b -34.1..34.1, z 0.8: the only way across. Kiosks 3 x 4 at b ±8 and ±25, big board                                               |
|                             | Building          | a -142..-112, b -45..45. Steps (-113.5, 0, 0) to (-112, 0, 0.8), w 30. Side door (-50, 35.6, 0) to (-50, 34.1, 0.8), w 6. Square a -202..-142 |
|                             | Roofs             | Glass hall a -112..-20, b -35..35, then narrow roofs to a 60                                                                                  |
| **6. Hall over the tracks** | Tracks, platforms | Tracks b ±2, ±15.3, ±19.3, ±32.6. Platforms a -110..110, b ±(3.65..13.65) and ±(20.95..30.95)                                                 |
| 8 tracks                    | Hall              | Deck a -12..12, b -50..50, z 7, shops at a -4..4. Free for all: a shortcut over the railway                                                   |
|                             | Stairs            | Islands (±12, b, 7) to (±27, b, 0.8), w 3, for b ±8.65 and ±25.95: eight. City (0, ±67, 0) to (0, ±50, 7), w 8                                |
|                             | Around            | Platform roofs a 27..75 and -75..-27. Bus station from b -67, bikes under the stair. Fence b ±37                                              |

## Nine tram stops

**The same in every plan:** tracks b ±1.675, strip and platform edge b ±3.2. Platform a -18..18, z 0.3, ramps of 5 down to z 0 (6%). The way across is paved flush.
Road 18 wide: kerb b ±9, pavement to ±12. Road 28 wide: kerb b ±14, pavement to ±19. Pole and display at the front end, a 16 for the tram to +a. Wire poles behind the platform at a ±15, or hooks on the houses.

| Tram stop                        | Road   | Platforms                                                                                    | Way to it                                                                                       | Cars and fences                                                                                       |
| -------------------------------- | ------ | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **1. Boulevard, side platforms** | 28     | b ±(3.2..6.5). Ramps a 18..23 and -23..-18. Shelters 5.2 x 1.5 at a -10 and 8                | Zebras with lights, a 23..28 and -28..-23, b -14..14, refuge at b ±(3.2..6.5)                   | Two lanes b ±(6.5..14). Railing b ±6.5. Fence between the tracks, a -18..18                           |
| **2. Avenue, thin platforms**    | 18     | b ±(3.2..5.5). Ramps as in 1. No shelter, only pole and railing                              | Zebras a 23..28 and -28..-23, no lights                                                         | One lane b ±(5.5..9). No parking a -40..40. Railing b ±5.5                                            |
| **3. Staggered**                 | 28     | b 3.2..6.5, a 18..54, and b -6.5..-3.2, a -54..-18. Ramps a 13..18 and -18..-13              | Zebras of the junction, a 8.5..13 and -13..-8.5. Side street a -5.5..5.5, its pavements to ±8.5 | Opposite each platform a turning lane or grass. Railing at the far end                                |
| **4. Cape**                      | 18     | The pavement itself, a -20..28, b ±(3.2..12), z 0.3. Shelter b ±(7..8.5)                     | Walk on. To the other side a 22..26: only 6.4 over the rails, kerb lowered                      | Slanted kerb a -35..-20 and 28..43. Cars drive on the rails, wait behind the tram. Bikes b ±(9.5..11) |
| **5. Raised road, lights**       | 18     | Wait on the pavement, b ±(9..12). Lane b ±(3.2..9), a -18..18 at z 0.25, ramps for cars of 5 | Zebra a 26..30. To the tram: straight over the raised lane                                      | Cars to +a stop at a -25, cars to -a at a 31. Other paving colour                                     |
| **6. From the road**             | 18     | None. Pole and small shelter on the pavement at a 14                                         | Zebra a 22..26, then over the lane to the doors                                                 | Stop line: cars to +a at a -20, to -a at a 27. No parking a -20..20                                   |
| **7. Island**                    | 28     | b -2..2, tracks at b ±3.525. Ramps a 18..23 and -23..-18. One roof a -12..12                 | Zebras with lights, a 23..28 and -28..-23                                                       | **Strip is 10.2 wide here:** tracks bend back at a 28..61. Lanes b ±(5.2..14). Fence b ±5.2           |
| **8. End of the line**           | 28     | As in 1, ramp only at a 18..23                                                               | Paved way round the buffers, a 23..28, b -14..14: no rails to cross                             | Tracks end at a 22. Crossover a -65..-30. Hut for drivers a 31..37                                    |
| **9. Interchange**               | square | Three, a -36..36: b -3..3 and ±(9.4..13.4). Tracks b ±4.525 and ±7.875                       | Paved ways a 41..45 and -45..-41, ramps between                                                 | No cars. Buses along b ±(13.4..17). Roof 60 x 5 in the middle                                         |

- **Loop instead of a stub:** one track turns with radius 25; platform on the straight part before it. See 23.
- **With buses (I):** plan 1 or 4 longer, a -28..28, strip paved.
- **Which one (I):** 28 m road: 1, 3 or 7. 18 m road: 2, 4 or 5. Narrower or old town: 6. Car-free: 9 or a flat 4. Ends: 8 or a loop.
- **In our code (I):** `fits` in `transit.ts` keeps 3 m between platform and side street. Pavement, zebra and ramp need 12.5 m on that end.

## What looks wrong

|     | Train station                                                       | Tram stop                                                       |
| --- | ------------------------------------------------------------------- | --------------------------------------------------------------- |
| 1   | A platform with no way to it, or stairs that end on a track         | One platform for both directions that is not between the tracks |
| 2   | Even gaps between all tracks                                        | A gap between platform and rails, or a car lane between them    |
| 3   | Stairs across the platform or at its very edge                      | No ramp and no crossing at the end                              |
| 4   | Tracks that run on side by side and never join                      | A shelter with its open side to the cars                        |
| 5   | A curve or slope in the platform                                    | A platform in a lane that does not bend, end or narrow          |
| 6   | One roof over the tracks of a small station                         | A stop in the junction, or a zebra that ends at a fence         |
| 7   | No square, bus or taxi; a building turned away from the city        | Parked cars between pavement and tram                           |
| 8   | Streets over the rails at every block, or no fence                  | The same layout on every width of road                          |
| 9   | A platform shorter than the train, or rails that end with no buffer | An island where the tracks do not spread                        |
| 10  | A footbridge under 5.7 m above the rail: the wire is there          | The pole at the back: it stands at the first door               |

**Not found or not sure:** platforms of small stations (the map server gave up), depth of an arch, distance between roof columns, halls and cross platforms
(only Leipzig: 267 x 33 m, S), the Yarra Trams design guide itself, drawings for Budapest, Toronto or Hong Kong. City looks are mostly from memory.

## Sources

- Measured: [OpenStreetMap via Overpass](https://overpass-api.de)
- Station rules, read: [Network Rail, platforms and passages](https://www.networkrail.co.uk/wp-content/uploads/2023/12/NR-GN-CIV-100-03-Station-Capacity-Planning-guidance.pdf), [Network Rail, footbridges and subways](https://www.networkrail.co.uk/wp-content/uploads/2024/05/NR-GN-CIV-200-07-Footbridges-Subways.pdf), [DB, station parts](https://infoplattform-personenbahnhoefe.deutschebahn.com/resource/blob/13798458/b9a8c6a586ea86d0dec0b275b0aa39e2/Massnahmenkatalog-Bauverfahren_V1-0_extern-data.pdf), [ProRail, demands for Eindhoven](https://www.prorail.nl/siteassets/homepage/projecten/eindhoven-tongelre/bijlage-1---topeisendocument-versie-0.3.pdf), [EU rule 1299/2014](https://www.legislation.gov.uk/eur/2014/1299/annex/adopted?view=plain+extent)
- Wikipedia, read: [Bahnsteig](https://de.wikipedia.org/wiki/Bahnsteig), [Railway platform](https://en.wikipedia.org/wiki/Railway_platform), [Portsea Island](https://en.wikipedia.org/wiki/Portsea_Island), [Tram stop](https://en.wikipedia.org/wiki/Tram_stop), [Haltestelle](https://de.wikipedia.org/wiki/Haltestelle), [Zeitinsel](https://de.wikipedia.org/wiki/Zeitinsel), [Trams in Budapest](https://en.wikipedia.org/wiki/Trams_in_Budapest)
- Tram rules, read: [Melbourne stop types, 2011](https://australasiantransportresearchforum.org.au/wp-content/uploads/2022/03/2011_Macdonald_Coxon.pdf), [Vienna, thesis 2022](https://repositum.tuwien.at/bitstream/20.500.12708/81455/1/Luenenborg%20Andreas%20-%202022%20-%20Radverkehr%20im%20Haltestellenbereich%20von%20Strassenbahnen.pdf), [Quebec, French rules](http://www.bv.transports.gouv.qc.ca/mono/1037677/04_Volume_C2.pdf), [Bremen, ramps](https://www.amtsblatt.bremen.de/fastmedia/233/2020_03_24_ABl_Nr_0046_signed.pdf), [Signs in Vienna](https://www.visitingvienna.com/transport/tramstop/)
- Trains, extract only: [platform heights](https://de.wikipedia.org/wiki/Bahnsteigh%C3%B6he), [Dutch network statement](https://www.prorail.nl/siteassets/homepage/samenwerken/vervoerders/documenten/2020-netverklaring-aanvullingen.pdf), [Dutch track spacing](https://oeververbindingen.nl/app/uploads/stadionpark-fis-1-hoofdrapport-externe-eindversie-3.pdf), [Winterthur](https://sbb-immobilien.ch/story/bahnhof-winterthur-neue-unterfuehrung-fuer-reisende-und-velos/), [Lenzburg](https://company.sbb.ch/de/ueber-die-sbb/projekte/deutschschweiz/aargau-solothurn/bahnhof-lenzburg/ausbau-publikumsanlage.html), [Vienna Hbf](https://austria-forum.org/af/AustriaWiki/Wien_Hauptbahnhof), [Munich](https://de.wikipedia.org/wiki/M%C3%BCnchen_Hbf), [Leipzig](https://www.leipzig-lexikon.de/VERKEHR/bh_hbf.htm), [coach letters](https://de.wikipedia.org/wiki/Bahnsteigabschnitt), [guide strip](https://lbm.rlp.de/fileadmin/lbm/Themen/Baurecht/Dokumente/Planfeststellung_Eisenbahn/Steinalben/01_Erlaeuterungsbericht.pdf), [shelters](https://infoplattform-personenbahnhoefe.deutschebahn.com/resource/blob/13207366/b3485bb1bd76b42f2a6e870faf7f88de/Anwenderinformation-zur-kostenoptimierten-Nachruestung-von-Wetterschutzhaeusern-data.pdf), [switches](https://rail-sim.de/forum/wcf/attachment/127979-weichenberechnung-pdf/), [masts](https://idoc.pub/documents/siemens-contact-lines-for-electric-railways-2nv8g55z6dlk), [UK parking](https://www.networkrail.co.uk/wp-content/uploads/2021/06/NR_GN_CIV_100_02_Station-Design.pdf), [French level crossings](https://www.sncf-reseau.fr/fr/a-propos/notre-strategie/renforcer-securite/traversee-voies-en-gare)
- Arches and islands, extract only: [Berlin](https://fr.wikipedia.org/wiki/Stadtbahn_de_Berlin), [arches let, Berlin](https://www.scielo.cl/pdf/arq/n96/en_0717-6996-arq-96-00124.pdf), [Zurich](https://de.wikipedia.org/wiki/Aussersihler_Viadukt), [Vienna](https://presse.wien.gv.at/1997/10/21/goerg-ederer-prototyp-eines-stadtbahnbogens-bezugsfertig), [Venice](https://en.wikipedia.org/wiki/Ponte_della_Libert%C3%A0), [Rügen](https://en.wikipedia.org/wiki/Strelasund_Crossing), [Hayling](https://en.wikipedia.org/wiki/Hayling_Island)
- Trams, extract only: [VicRoads 03-03](https://www.vicroads.vic.gov.au/-/media/files/technical-documents-new/road-design-notes/road-design-note-0303--accessible-tram-stops-in-safety-zones.ashx), [Zurich airport line](https://www.vbg.ch/wp-content/uploads/2025/07/22.03.01-anhang-1-netzzugangsbedingungen-vbg.pdf), [Bremen area](https://www.vbn.de/fileadmin/content/_VBN/Presse_News/Publikationen/Haltestellen_im_VBN.pdf), [Geneva](https://www.tpg.ch/sites/default/files/2019-12/8_Am%C3%A9nagement%20des%20arr%C3%AAts.pdf), [NACTO](https://nacto.org/publication/transit-street-design-guide/stations-stops/stop-design-factors/accessible-paths-slopes/), [Cerema, crossings](https://doc.cerema.fr/digitalCollection/DigitalCollectionAttachmentDownloadHandler.ashx?documentId=18724&parentDocumentId=16465&skipCopyright=true&skipWatermark=true), [BASt, Z crossings](https://bast.opus.hbz-nrw.de/frontdoor/deliver/index/docId/2435/file/V-%C3%9Cberquerungsstellen-FE82+0613-SB.pdf), [54 m trams](https://en.wikipedia.org/wiki/Grand_Boulevard_(Budapest))
