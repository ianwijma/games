# Metro and elevated rail

Study for the map generator, 2026-12-23. **V** = read or measured on a source
(some only in a search excerpt or a copy of a standard). **I** = inferred or
from memory. "OSM" = measured here on OpenStreetMap: straight lines from stop to
stop, outlines good to about 20%.

## What makes it look real

1. Long straights and wide, smooth curves. Never a 90 degree corner.
2. Stations at big junctions: 53 to 73% are within 100 m of one (V, 4 of 5 cities).
3. Stops closer downtown (500 to 900 m) than outside (0.8 to 1.3 km).
4. The viaduct is a ribbon of one width over a wide road, with a regular row of columns.
5. An elevated station is a fat long box on that ribbon, with stairs to both pavements.
6. A metro shows only as 3 to 6 small stairs around each station, on both sides of the road.
7. Lines cross downtown and meet at 1 to 3 transfer stations.
8. Lines end at something: airport, port, estate, beach, depot.
9. A change of level needs a long ramp, a trench and a tunnel mouth.
10. A yard at the edge, with a fan of side by side tracks.

## Sizes

| Thing                              | Size                                                                 | Mark |
| ---------------------------------- | -------------------------------------------------------------------- | ---- |
| Concrete deck, 2 tracks / 1 track  | 9 to 9.2 m / about 5 m                                               | V, I |
| Deck outlines, median (OSM)        | Chicago 7.3, Paris 8.4, Vienna 9.6, Berlin 11 m                      | V    |
| Concrete columns                   | every 28 to 37 m, 1.2 to 2 m thick                                   | V    |
| Old steel columns (New York, 1915) | every 15 m (12 to 18), longer over crossroads                        | V    |
| Height                             | 5.5 m clear under, rail about 12.5 m up                              | V    |
| Monorail                           | beam 0.85 m, two beams 3.7 m apart, columns every 20 to 30 m         | V    |
| Elevated station                   | 140 x 21 to 22 m, concourse 7.5 m up                                 | V    |
| Platform length                    | small 40 to 50, Paris 77, Berlin 118, Bangkok station 150, big 185 m | V    |
| Underground station box            | 225 x 20 m, 15 m high                                                | V    |
| Depot                              | 5 to 10 ha small, 15 to 30 ha large, 60 ha huge                      | V    |
| Minimum radius, modern metro       | 200 m tunnel, 120 m viaduct (Delhi); 230 m (Washington)              | V    |
| Minimum radius, old or light lines | Paris 40, New York 45, Chicago 27, London DLR 38 m                   | V    |
| Platforms                          | straight (Delhi: radius 1,000 m or more)                             | V    |
| Maximum slope                      | 4% (Delhi, Cairo), 3% (Lahore), 12% Lausanne M2                      | V    |
| Ramp at 4%                         | viaduct to ground 350 m, to tunnel 650 m                             | I    |

**A portal from above (I):** the deck comes down onto a solid wall, runs fenced on the ground, drops into a trench 8 to 10 m wide, then a black mouth. In a median, park edge or rail corridor.

## Network shapes

| Shape                 | Real example                                           | Mark | Fits 4 to 7 km (I)     |
| --------------------- | ------------------------------------------------------ | ---- | ---------------------- |
| One line              | Genoa 7.1 km, 8 stations; Brescia 13.7 km, 17          | V    | Small island           |
| Two lines, cross      | Warsaw: 21 and 18 stops, 1 transfer                    | V, I | Best for 2 lines       |
| Two lines, meet twice | Rennes: 22 km, 28 stations, 2 transfers                | V    | Yes                    |
| Two lines, one hub    | Lausanne: 13.7 km, 28 stations                         | V    | Yes                    |
| Three, triangle       | Prague: 61 stations, transfers Muzeum, Mustek, Florenc | V    | Best for 3 lines       |
| Three at one point    | Budapest, Deak ter (3 of 4 lines)                      | V    | Possible               |
| Trunk with a Y        | Miami Metrorail: airport branch 3.9 km, 23 stations    | V    | Good for the airport   |
| Y at the far end      | Vancouver Canada Line: 19 km, 17 stations              | V    | Yes                    |
| Circle                | Glasgow: 10.5 km, 15 stations                          | V    | Yes, about 3 km across |
| Small downtown loops  | Miami Metromover: 3 loops, 21 stations, 7.1 km         | V    | Downtown only          |
| Grid, ring + radials  | Only very big cities                                   | I    | No                     |

**Stations in a 5 x 5 km central square** (OSM, V): Paris 98, Vienna 34, Lyon 23, Prague 19, Rennes 18, Copenhagen 18, Sofia 17, Lisbon 11, Warsaw 10.

**Ends and links (I):** a line runs edge to edge through the centre and main rail station. Ends: airport, port, beach, big estate, stadium, depot. Two lines cross at 45 to 90 degrees with one shared station.

## Station spacing (OSM, V; medians)

| System                     | Spacing          | Middle of line / outer ends  |
| -------------------------- | ---------------- | ---------------------------- |
| Miami Metromover           | 310 to 325 m     | same                         |
| Paris, lines 1 to 13       | 420 to 710 m     | line 1: 520 / 815 m          |
| Rennes, Glasgow            | 560 to 785 m     | Rennes A: 520 / 610 m        |
| Chicago Brown, Red         | 720, 865 m       | 670 / 850, 930 / 1,165 m     |
| Copenhagen, Bangkok BTS    | 780 to 1,030 m   | Bangkok: about 800 / 1,100 m |
| Prague, Warsaw             | 830 to 1,125 m   | Prague: about 780 / 1,200 m  |
| Vancouver, Miami Metrorail | 1,200 to 1,550 m | fast regional style          |

**What picks the spot:** a junction of main roads (V: within 100 m are Lisbon 73%, Paris 69%, Warsaw 60%, Berlin 53%, random points 21 to 28%; deep Prague does not follow this). Also squares, rail station, stadium, mall, hospital, airport (I).

## How a line runs

| Topic           | Finding                                                                                            | Mark |
| --------------- | -------------------------------------------------------------------------------------------------- | ---- |
| Following roads | Track within 30 m of a main road: 31% (Prague) to 61% (Lisbon), random 20 to 28%                   | V    |
| Elevated        | Over a street: Brooklyn 73%, Miami and Bangkok at least 40%. Miami also uses an old rail corridor  | V    |
| Bridges         | Own: Vancouver SkyBridge 616 m, span 340 m. Shared: Porto (metro over road), Prague Nusle (inside) | V    |
| A 1 km strait   | Tunnel (nothing seen), a deck on the road bridge, or own bridge on 3 to 5 piers                    | I    |
| Airport         | Branch or line end, station at the terminal. Canada Line runs partly at ground level there         | V, I |

## Elevated structures from above

| Part                    | What you see                                                                             | Mark |
| ----------------------- | ---------------------------------------------------------------------------------------- | ---- |
| Old steel (NY, Chicago) | Dark open deck, ties visible, striped shadow, house fronts close                         | I    |
| Steel on a narrow road  | Road 13 m or less: column pairs on the pavements, 0.5 m behind the kerb, 14 m apart      | V    |
| Steel on an 18 m road   | Column pairs in the roadway, 8 m apart, cars pass between and outside                    | V    |
| Concrete (Bangkok)      | Pale solid deck, one column row in the median, solid shadow. Boulevard or wide avenue    | V, I |
| Monorail                | Two thin beams, street seen between them, T-shaped columns                               | V, I |
| Hanging (Wuppertal)     | 10 of 13 km over a river on A-frame legs, 12 m over water, 8 m over street, 472 supports | V, I |
| Corners and shadow      | A wide arc over the pavement or a lot corner. Shadow offset like a bridge's              | I    |
| Station                 | Roof over both platforms, track slot between. Side platforms usual, island at transfers  | V, I |
| Station legs and stairs | One median pier with arms; 2 to 4 stairs to both pavements, footbridge, a lift           | V, I |
| Yard                    | Flat ground beside the line, a ramp, 6 to 30 parallel tracks, a long shed                | I    |

## Metro from above

| Thing        | Finding                                                                                                                                              | Mark |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Entrances    | Median per station: Paris 3, Rennes 3, Berlin 4, Prague 6; big ones 7 to 10                                                                          | V    |
| Distance     | Median from station centre: Rennes 23, Paris 58, Berlin 70, Prague 88 m                                                                              | V    |
| Stair        | 2.4 m wide at least (New York, off-street rule)                                                                                                      | V    |
| Look         | Opposite corners; 3 x 8 m hole with railing and lit sign, or kiosk, or canopy                                                                        | I    |
| Lift, square | Glass box 3 x 3 m; paved square 30 to 60 m with bikes, kiosk, bus stops                                                                              | I    |
| Vents        | Flat grates in the pavement (about 4 x 5 m); shafts 4 x 4 m at each station end, 10 to 20 m past the platform. One big group in Washington: 6 x 50 m | V    |

## Walkable tunnels and stations (later layer)

| Space            | Size                                                                    | Mark |
| ---------------- | ----------------------------------------------------------------------- | ---- |
| Running tunnel   | 2 round tubes of 5.6 m, or 1 box about 9 x 5 m                          | V, I |
| Walkway, passage | side walk 0.6 m; cross passage every 244 m at most, 1.1 x 2.1 m         | V    |
| Platform         | 80 to 120 m long, 4 m (side) or 7 to 10 m (island)                      | V    |
| Hall, corridors  | hall 16 to 20 x 70 to 100 m; corridors 3 to 6 m wide, 10 to 60 m long   | I    |
| Rooms, hideouts  | fan room 14 x 14 m (V), staff rooms at ends, crossovers and sidings (I) | V, I |

## Rules for a generator (game numbers, I)

1. Lines per island: 1 to 2 up to 4 km, 2 to 3 up to 6 km, 3 to 4 above.
2. Shape: 1 = across through downtown. 2 = cross. 3 = triangle, 3 transfers. A ring only as a whole loop.
3. A line is 1.0 to 1.5 times the island's width, with 6 to 14 stations.
4. Spacing 500 to 800 m downtown, 800 to 1,200 m outside. Never under 350 m; over 1.5 km only over water or to the airport.
5. Always a stop: CBD centre, airport, port, beach, each side of a strait.
6. At least 6 in 10 stations within 120 m of a main-road junction or square.
7. Run along boulevards and avenues. Cut across blocks only in tunnels.
8. Radius 150 m or more (metro 200); an old steel line may have 1 or 2 tight 40 to 80 m corners. Platforms straight.
9. Viaduct 9 m wide; columns every 30 m (concrete) or 15 m (steel), none inside a junction.
10. At game scale: elevated station 90 x 20 m with 75 x 4 m platforms; metro platform 80 x 8 m.
11. Metro entrances 3 to 4 per station, 6 at a transfer, 20 to 90 m out, on both sides of the road.
12. Vent grates: 1 or 2 near each station, plus one halfway on gaps over 800 m.
13. Ramp 350 m (viaduct to ground) or 650 m (viaduct to tunnel), with no road across it.
14. Lines cross at two levels (+8 and ground, or -12 and -20), never flat.
15. A short tail track past each last stop; one 2 to 5 ha yard per network, at a line end.

Note for map.md (I): the express viaduct and the raised highway are both at +8.
In a highway median the road must widen by about 10 m, or one must go higher.

## What looks fake

1. Right angle corners, or a line that zigzags to touch every stop.
2. Stations spaced like beads, or in the middle of nothing.
3. A viaduct through buildings, or columns in the lanes of a 10 m street.
4. A line that just stops: no terminus, yard or reason.
5. Lines crossing with no station, again and again, or two on parallel streets.
6. A tunnel that becomes a viaduct within 100 m.
7. Columns at random distances, or in a junction, river channel or driveway.
8. A station no wider than the line, with no roof or stairs.
9. One metro stair per station, all facing the same way.

**Not found:** New York or Bangkok deck width, a published portal ramp length,
kiosk, lift or mezzanine sizes, station siting rules from a metro agency.

## Sources

- Measured: [OpenStreetMap via Overpass](https://overpass-api.de)
- Wikipedia: [Glasgow](https://en.wikipedia.org/wiki/Glasgow_Subway), [Metromover](https://en.wikipedia.org/wiki/Metromover), [Lausanne](https://en.wikipedia.org/wiki/Lausanne_Metro), [Rennes](https://en.wikipedia.org/wiki/Rennes_Metro), [list of metros](https://en.wikipedia.org/wiki/List_of_metro_systems), [Prague](https://en.wikipedia.org/wiki/Prague_Metro), [Deak ter](https://en.wikipedia.org/wiki/De%C3%A1k_Ferenc_t%C3%A9r_metro_station), [Canada Line](https://en.wikipedia.org/wiki/Canada_Line), [Miami Metrorail](https://en.wikipedia.org/wiki/Metrorail_(Miami-Dade_County)), [Nusle](https://en.wikipedia.org/wiki/Nusle_Bridge), [SkyBridge](https://en.wikipedia.org/wiki/SkyBridge_(TransLink)), [DLR](https://en.wikipedia.org/wiki/Docklands_Light_Railway), [Lahore](https://en.wikipedia.org/wiki/Orange_Line_(Lahore_Metro)), [Bastille](https://en.wikipedia.org/wiki/Bastille_(Paris_M%C3%A9tro)), [New York A Division](https://en.wikipedia.org/wiki/A_Division_(New_York_City_Subway)), [Chicago Loop](https://en.wikipedia.org/wiki/The_Loop_(CTA))
- Structures: [New York steel elevated](https://www.nycsubway.org/wiki/Chapter_13._Design_of_Steel_Elevated_Railways), [Porto bridge](https://structurae.net/en/structures/dom-luis-i-bridge), [BTS Bangkok](https://www.bts.co.th/eng/library/system-design.html), [Kochi DPR](https://kochimetro.org/wp-content/uploads/dpr.pdf), [Mundka DPR](https://hmrtc.org.in/ReadWriteData/Mundka_Bahadurgarh_DPR.pdf), [Monterrey viaduct](https://www.pci.org/PCI_Docs/Design_Resources/Guides_and_manuals/references/bridge_design_manual/JL-09-Fall-Metrorrey_s_Linea_2_Extension_Viaduct.pdf), [Mumbai stations](https://mmrda.maharashtra.gov.in/sites/default/files/2021-10/Metro%20Line%2012.pdf), [Pune DPR](https://devgatha.in/wp-content/uploads/2025/01/DPR_of_Metro_NOV_2015_2_compressed-1.pdf), [Wuppertal flyer](https://schwebebahn.de/cms/uploads/WSW_Schwebebahn_Flyer_Die_Geschichte_der_Wuppertaler_Schwebebahn_62a3bedfac.pdf)
- Monorail: [Kennedy](https://monorails.org/webpix%202/RyanRKennedy.pdf), [JICA](https://openjicareport.jica.go.jp/pdf/12234092_03.pdf)
- Standards: [Delhi dimensions](https://www.scribd.com/document/364687190/DMRC-PH-III-SOD-1), [Delhi Phase IV](https://www.scribd.com/document/474892412/4-ODS-OCS-Phase-IV-pdf), [Washington radius](https://usace.contentdm.oclc.org/utils/getfile/collection/p16021coll7/id/10376), [Cairo](https://openjicareport.jica.go.jp/pdf/12001715_08.pdf), [NFPA 130](https://atapars.com/wp-content/uploads/2021/01/atapars.com-NFPA-130-2007.pdf), [New York stairs](https://zr.planning.nyc.gov/index.php/article-iii/chapter-7/37-41)
- Vents: [Tunnels and Tunnelling](https://www.tunnelsandtunnelling.com/analysis/metro-ventilation/), [Singapore](https://www.scribd.com/document/465677132/LTA-ADC-Section-3-Rail-Design-Requirements), [grates](https://www.scribd.com/document/512233788/Metro-Rail-Design-Criteria-Section-03-Rev-1-11-09-10), [Los Angeles](https://www.metro.net/documents/2025/01/part-1-of-3pdf/), [Washington vents](https://www.ncpc.gov/files/projects/2025/7466_Smithsonian_Metrorail_Station_Vent_Modifications_Submission_Materials_Dec2025.pdf)
- Depots: [Mandale](https://www.freepressjournal.in/mumbai/mandale-metro-depot-receives-epc-world-award-marks-milestone-in-mumbais-metro-expansion), [Gurugram](https://documents1.worldbank.org/curated/en/099071326221514171/pdf/P510062-8e28aa64-e51a-49dd-b72f-63086a6d5d1a.pdf), [Sao Paulo](https://en.wikipedia.org/wiki/List_of_S%C3%A3o_Paulo_Metro_yards)
