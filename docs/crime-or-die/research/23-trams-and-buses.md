# Trams and buses

Study for the map generator, 2026-12-23. **V** = read or measured on a source
(some only as a search extract). **I** = inferred or from memory. **OSM** =
measured on OpenStreetMap in a 6 x 6 km box round the centre of each city:
straight lines, regional buses that pass through counted.

## What makes it look real

1. A tram line crosses the city through the centre; it seldom ends downtown (V).
2. Lines bunch on one or two central streets and fan out further on (V).
3. A stop every 300 to 500 m, in pairs: one for each direction (V).
4. A tram ends in a loop or a stub with buffers, a bus at a stand or loop (V).
5. Two thin rails, a mast every 30 m or so, wires across corners (V, I).
6. Tracks sit in the middle of wide streets, sometimes on grass (V, I).
7. Stops lie just after a crossing, at the zebra (V).
8. The railway station has the biggest square: a fan of bus bays (V, I).
9. A bus box on the road is long, about 37 m, with a small shelter (V).
10. One big depot with rows of parked vehicles, at the edge of town (I).

## Sizes

| Thing                              | Size                                              | Mark |
| ---------------------------------- | ------------------------------------------------- | ---- |
| Tram                               | 23 to 43 m long, 2.3 to 2.65 wide                 | V    |
| Bus: standard, articulated, double | 12.1, 18.1, 10.1 to 11.4 m long; 2.55 wide        | V    |
| Bus turning circle                 | 12.5 m outer, 5.3 m inner radius                  | V    |
| Own trackbed, two tracks           | 6.85 m, track centres 3.35 m with masts between   | V    |
| Two trams in a mixed street, least | 6.3 m                                             | V    |
| Platform: side; island             | 3.3 to 3.8 m wide, 33 to 60 long; 2.5 to 3.6 wide | V    |
| Tight tram curve, planned          | 25 m radius (22.75 in a tight spot)               | V    |
| Steep tram lines                   | 7.7 to 11.6%; Lisbon 13.8%                        | V    |
| Contact wire, mast spacing         | 5.6 m high; masts up to 30 m apart, 55 heavy wire | V    |
| Bus lane                           | 3.0 to 3.5 m; 4.0 to 4.5 with bikes               | V    |
| Bus stop box (London)              | 37 x 3 m; 25 if quiet; 49 for articulated         | V    |
| Bus bay cut into the pavement      | about 53 m with its tapers                        | V    |
| Bus stand (waiting place), each    | 12 x 3 m, 9 m between buses                       | V    |
| Bus station; its bays              | 180 x 45 m for 13; straight 3.5 m, sawtooth 7 m   | V    |
| Shelter                            | 1 to 4 panels of 1.3 m                            | V    |
| Depot: bus, tram                   | 160 to 250 m² per bus; 870 to 1,030 per tram      | V    |

## Networks

Whole tram network first, then what lies inside the 6 x 6 km box (OSM).

| City      | Tram lines, km, stops | Box: tram lines, stops | Box: bus lines, stops | Bus through / end at / miss centre | Most bus lines at a stop | Homes within 300 / 400 m |
| --------- | --------------------- | ---------------------- | --------------------- | ---------------------------------- | ------------------------ | ------------------------ |
| Besançon  | 2, 14.5, 31           | 2, 22                  | 31, 206               | 9 / 5 / 17                         | 11                       | 95 / 97%                 |
| Ulm       | 2, 19.1, 40           | 2, 48                  | 39, 171               | 15 / 18 / 6                        | 21                       | 87 / 95%                 |
| Würzburg  | 5, 19.7, 48           | 6, 40                  | 55, 213               | 19 / 12 / 24                       | 33                       | 91 / 96%                 |
| Innsbruck | 5 + 1, 26.6, 62       | 6, 55                  | 51, 177               | 11 / 37 / 3                        | 40                       | 95 / 97%                 |
| Freiburg  | 5, 32.3, 73           | 7, 59                  | 26, 71                | 2 / 15 / 9                         | 14                       | 82 / 91%                 |
| Cambridge | none                  | none                   | 25, 116               | 6 / 18 / 1                         | 8                        | 88 / 98%                 |

Network figures V (Braunschweig: 6 lines, 42.3 km, 81 stops). "Centre" = a stop within 700 m. "Homes" = buildings tagged as homes or untyped. Box line counts include some variants.

- Trams are radial. All 5 Freiburg lines cross the city, 4 meet at one central stop. Besançon's 2 lines share a 3.5 km trunk (V).
- Loops: Würzburg has 8; Ulm one at all 4 ends and 3 along the way. With no room, two-headed trams just reverse (V).
- Buses fill what trams leave: radial, through lines, and many that only feed a station or cross town (V, I). Ring lines are few (I).
- Frequent parallel bus routes lie about 800 m apart, so nobody walks over 400 m. Without frequent service, lines meet at one hub at set minutes (V).
- London: 95% live within 400 m of a bus stop (V).

## Stops

Median distance to the next stop in metres (OSM): all / under 1 km from the centre / over 2 km out.

| Mode | Besançon        | Ulm             | Würzburg        | Innsbruck       | Freiburg        | Cambridge       |
| ---- | --------------- | --------------- | --------------- | --------------- | --------------- | --------------- |
| Tram | 397 / 373 / 391 | 401 / 518 / 366 | 374 / 388 / 420 | 311 / 297 / 489 | 396 / 339 / 421 | none            |
| Bus  | 300 / 254 / 334 | 376 / 403 / 332 | 383 / 411 / 363 | 373 / 376 / 384 | 402 / 460 / 436 | 376 / 415 / 342 |

- In a 6 km city there is no clear change from centre to edge. Half of all gaps lie between about 250 and 550 m (V).
- US buses, range (typical): centre 90 to 300 m (180), urban 150 to 370 (230), suburbs 180 to 760 (300) (V).
- London: no more than 400 m apart. German planning circles round a stop: 300 m centre, 400 dense, 600 thin (V).

| At a crossing      | When and why                                            | US kerb length | Mark |
| ------------------ | ------------------------------------------------------- | -------------- | ---- |
| Far side (after)   | Default. People cross behind; signals can give priority | 27 m           | V    |
| Near side (before) | Stop signs, no room after, one-lane one-way streets     | 30 m           | V    |
| Mid-block          | A big place to serve, long blocks                       | 46 m           | V    |

A London stop with over 25 to 30 buses an hour is split in two or more (V).

## Streets

| Point              | Rule                                                                            | Mark |
| ------------------ | ------------------------------------------------------------------------------- | ---- |
| Middle of street   | Fastest. Island or side platforms; left turns are banned or signalled           | V    |
| At the side        | Only where few drives and side streets cross                                    | V    |
| Own strip, grass   | Grass up to just below the rail head. Germany has about 600 km of green track   | V    |
| Mixed with cars    | Narrow and old streets: rails in the asphalt                                    | I    |
| One-way pair       | The two directions on parallel streets, 100 to 200 m apart                      | V    |
| Big junction       | Rails go straight over, paved flush                                             | V    |
| Bridge             | Same deck, rails in the two middle lanes, masts on the edges                    | I    |
| Pedestrian street  | Rails flush with the paving, 10 to 20 km/h, raised platforms at stops           | V    |
| Tram on 19 to 20 m | 6.5 m tracks, one car lane each way, side platforms staggered across a crossing | I    |
| Buses              | 11 m street: mixed traffic. Bus lane: kerbside, with 2 or more lanes each way   | I    |

## Seen from above

| Item          | What is drawn                                                                                   | Mark |
| ------------- | ----------------------------------------------------------------------------------------------- | ---- |
| Rails and bed | 2 thin lines per track, about 1.4 m apart; asphalt, setts, grass, or grey gravel outside town   | I    |
| Masts, wires  | Centre pole with two arms, or side poles with a wire across; a web of wires on corners          | V    |
| Tram platform | Pale raised slab, ramp at both ends, shelter, rail on the car side                              | V, I |
| Turning loop  | Radius 25 m, so about 55 m across; grass, kiosk, a second track or bus bays inside              | V, I |
| Bus stop      | Flag pole, shelter with a glass roof about 4 x 1.5 m                                            | I    |
| Bus box, UK   | Broken yellow line 200 mm wide, "BUS STOP" once per 12 m                                        | V    |
| Bus lane      | 250 to 300 mm solid line, "BUS LANE" at most 300 m apart, letters 1.6 or 2.8 m tall             | V    |
| Lane colour   | Often red (London), green (Edinburgh), or only lines. Germany: white, zigzag at stops           | V, I |
| Bus station   | Long islands with shelters, or a sawtooth kerb; a small office                                  | V, I |
| Bus loop      | About 60 x 25 m for articulated buses. With trams: trams outside, buses inside, shared platform | V    |
| Depots        | Tram: a fan of tracks into a long shed. Bus: rows in a yard, tall doors, a wash, fuel pumps     | I    |

## How often, how fast, how many

| Service (every: peak or day / quiet)                                      | Speed         | Mark |
| ------------------------------------------------------------------------- | ------------- | ---- |
| Ulm tram, 5 / 30 min                                                      | 20 km/h       | V, I |
| Besançon tram, 5 to 9 min, trunk 3 to 5                                   | 19 km/h       | V    |
| Freiburg tram, 6 to 10 min                                                | 16 to 19 km/h | V, I |
| Innsbruck tram, 10 / 15 to 30 min                                         | 16.5 km/h     | V    |
| Bus: Regensburg 20 min, Göttingen 30, trunks twice as often; London speed | 14.6 km/h     | V    |

Vehicles on one line = (2 x length / speed + two turns of 5 min) / headway, rounded up. The 5 min is I.

- Tram, 8 km at 18 km/h: every 5 / 10 / 20 min needs 13 / 7 / 4. At 10 min they are 3 km apart.
- Bus, 6 km at 15 km/h: 12 / 6 / 3. At 10 min they are 2.5 km apart.
- Waiting places at a London terminus, by buses per hour of all lines: under 5 one, 5 to 9 two, 10 to 12 three, more four (V).

## Working together

| Place                   | What is there                                                      | Mark |
| ----------------------- | ------------------------------------------------------------------ | ---- |
| Station square          | Tram at the door, bus stops within 100 m, taxi rank, bikes, kiosks | V, I |
| Central tram stop       | Most lines meet; wide platforms; few or no cars                    | V, I |
| Metro, express station  | Bus and tram stops within 100 m, other links within 200 m          | V    |
| Tram end                | Loop with bus stand or park-and-ride; buses carry on to the edge   | V, I |
| Suburbs, industry, port | Bus only, every 20 to 30 min; one line to the port gate            | I    |
| Airport, beach          | Bus bays at the terminal; rail or a tram where it pays             | I    |
| Metro or express line   | Buses and trams do not run long beside it; they cross and feed it  | I    |

## Rules for a generator

1. Trams in a 6 km city: 2 to 5 lines, 20 to 60 stops (V), each line 6 to 12 km (I).
2. A tram line runs edge to edge through the centre. Lines share a central trunk of 1 to 3.5 km (V, I).
3. Buses: real 6 km boxes hold 70 to 210 stop names (V). For the game, 10 to 25 lines of 4 to 10 km (I).
4. Stops 300 to 450 m apart, never under 150 or over 700 in town (V, I).
5. Frequent bus routes 600 to 900 m apart. At least 90% of homes within 400 m of a stop (V).
6. Stops go after the crossing; the other direction across the junction or up to 50 m away (V, I).
7. Trams only on boulevards and avenues of 19 m or more, at most one pedestrian street (I).
8. Buses on any street, never in lanes or alleys (I).
9. Tram curves of 25 m radius or more. Grades up to 8%, rarely 10% (V, I).
10. Every line ends in a loop, stub or stand with room for 1 to 4 vehicles (V).
11. Most lines meet at the station square or a bus station: 8 to 18 bays, 100 x 40 to 180 x 45 m (V, I).
12. One bus depot (2 ha per 100 buses) and one tram depot on a line (V). In game size 80 x 120 m (I).
13. Moving vehicles: one every 1 to 3 km per direction: 4 to 8 on a tram line, 3 to 6 on a bus line (I).

## What looks fake

| Shape                                               | Detail                                                           |
| --------------------------------------------------- | ---------------------------------------------------------------- |
| 1. Rails that end with no loop, buffer or depot     | 6. Stops at even steps that ignore crossings and squares         |
| 2. Corners sharper than a tram can turn             | 7. Trams without masts or wires, or wires that stop at corners   |
| 3. A stop on one side only, or inside a junction    | 8. Platforms in a car lane, or shelters that block the pavement  |
| 4. A tram line that never reaches the centre        | 9. A station with no buses, or a bus station far from everything |
| 5. A line on every main road, or one bus per street | 10. Vehicles bunched while the rest of the line is empty         |

## Sources

- OpenStreetMap: <https://overpass-api.de>
- Tram cities: <https://de.wikipedia.org/wiki/Stra%C3%9Fenbahn_W%C3%BCrzburg> <https://de.wikipedia.org/wiki/Stra%C3%9Fenbahn_Ulm> <https://de.wikipedia.org/wiki/Stra%C3%9Fenbahn_Innsbruck> <https://de.wikipedia.org/wiki/Stra%C3%9Fenbahn_Braunschweig> <https://en.wikipedia.org/wiki/Trams_in_Freiburg_im_Breisgau> <https://fr.wikipedia.org/wiki/Tramway_de_Besan%C3%A7on>
- Platforms, trackbed, wires, radius (Nuremberg): <https://www.regierung.mittelfranken.bayern.de/mam/service/planfeststellung/pls_bauernfeind/ul_01_erl%C3%A4uterungsbericht.pdf>
- Street widths: <https://ortsdurchfahrt-reinhardtsgrimma.de/rast06.html> (unofficial RASt 06) <https://globaldesigningcities.org/publication/global-street-design-guide/designing-streets-people/designing-transit-riders/transit-facilities/geometry/>
- Grass track, loops: <https://de.wikipedia.org/wiki/Rasengleis> <https://de.wikipedia.org/wiki/Wendeschleife>
- Gradients: <https://www.guinnessworldrecords.com/world-records/761204-steepest-railway-gradient-adhesion> <https://en.wikipedia.org/wiki/P%C3%B6stlingbergbahn> <https://en.wikipedia.org/wiki/List_of_steepest_gradients_on_adhesion_railways>
- London: <https://content.tfl.gov.uk/bus-stop-design-guidance.pdf> <https://content.tfl.gov.uk/bus-priority-best-practice-design-guidance-nov-2025.pdf> <https://content.tfl.gov.uk/station-public-realm-design-guidance-15.pdf> <https://www.londontravelwatch.org.uk/news/blog-post-the-ever-decreasing-speed-of-londons-buses/>
- Road markings: <https://assets.publishing.service.gov.uk/media/5c4ace6ded915d38a0611abc/traffic-signs-manual-chapter-05.pdf> <https://en.wikisource.org/wiki/Traffic_Signs_Manual/Chapter_5/2009/17>
- Stops: <https://nacto.org/wp-content/uploads/tcrp_report_19.pdf> <https://njtpa.org/wp-content/uploads/2026/01/Bus-Stop-Safety-Tool-Box_final13.pdf> <https://nacto.org/publication/urban-street-design-guide/street-design-elements/transit-streets/bus-stops/> <https://www.fh-erfurt.de/Dokumente/Personen/WLV/LbA_Schmidt_Wuertz/M4010_Heft1_Skript_2026.pdf>
- Route spacing, one-way pairs: <https://humantransit.org/2010/02/the-power-and-pleasure-of-grids.html> <https://www.thegpsc.org/sites/default/files/globalsprawl_11_principle_6_humanscalestsmallblocks_1.pdf>
- Vehicles: <https://www.mercedes-benz-bus.com/int/en/models/citaro/facts-citaro.html> <https://en.wikipedia.org/wiki/Alexander_Dennis_Enviro400>
- Stations, depots: <https://vm.baden-wuerttemberg.de/de/service/presse/pressemitteilung/pid/neuer-zentraler-omnibusbahnhof-fuer-pforzheim> <https://www.td.gov.hk/filemanager/en/content_5055/V9_08_2026.pdf> <https://www.ppiaf.org/sites/ppiaf.org/files/documents/toolkits/UrbanBusToolkit/assets/3/3.3/35(vii)b.html> <https://www.mvg.de/projekte/tram/bhs.html?lang=en>
