# Coasts: where land meets water

Study for the map generator, 2026-12-23. Follows
[15-procgen-coastline-terrain.md](15-procgen-coastline-terrain.md), which is
about the outline of a whole island. This one is about the last 300 m.

**V** = read or measured on a source. **I** = inferred. Measured on about 150
beaches in 9 cities on OpenStreetMap. The games' own coasts were not measured.

## What makes it look real

1. A long beach is a wide beach: width is about 1.85 times the root of the
   length, give or take a factor 1.9 (V).
2. Most beaches are small. One in ten is shorter than 72 m, half are shorter
   than 186 m, one in ten is longer than 1,247 m (V).
3. The road is smooth and the waterline is not. The width in between follows
   from that. A strip of one width is what looks generated.
4. A beach ends at a rocky point. The sand gets narrower over 50 to 150 m until
   it is gone (I). It never just stops.
5. A bay is a crescent, 0.27 to 0.42 as deep as it is wide (V). Most sand lies in
   the sheltered half.
6. A green coast has 1 or 2 small beaches per kilometre, 28 to 130 m long and 13
   to 29 m wide (V).
7. The road runs 66 to 350 m from the water in a city (V), and moves inland at a
   cliff.
8. Cliffs need a rim, a dark face, a shadow, boulders and foam.
9. Built edges are straight: sea walls and tipped stone, 5 to 12 m wide (I).
10. Groynes are about 60 m long (V) and 100 to 200 m apart (I). Sand piles up on
    one side, so the edge looks like a saw.

## Kinds of edge

| Kind                | Road to water   | Length        | From above                             |
| ------------------- | --------------- | ------------- | -------------------------------------- |
| Small beach         | 40 to 150 m (I) | 60 to 500 m   | Crescent between rocks, lawn behind it |
| Long beach          | 70 to 350 m (V) | 1 to 4 km     | Nearly straight, boulevard behind it   |
| Sea wall            | 10 to 30 m (I)  | any           | Straight, dark water at the wall       |
| Tipped stone        | 5 to 12 m (I)   | any           | A straight speckled band               |
| Cliff               | 50 to 400 m (I) | 0.1 to 5 km   | Rim, face, shadow, boulders            |
| Marsh               | wide (I)        | km            | Ragged, green and brown, creeks        |
| River mouth         | not measured    | 20 to 150 m   | A channel with a sand bar              |
| Plots with a jetty  | 20 to 60 m (I)  | 20 to 60 each | Lawn, wall, a thin jetty               |

## Piers

| Pier                | Length      | Shape                                                                   |
| ------------------- | ----------- | ----------------------------------------------------------------------- |
| Santa Monica        | 503 m (V)   | A deck of 92 m wide with the rides, then a thin walk of 11 to 20 m      |
| Brighton Palace     | 513 m (V)   | Thin neck, body of 24 to 36 m, head of 96 x 130 m with the rides        |
| Galveston Pleasure  | 366 m (V)   | 38 m wide all the way, head of 60 m                                     |
| Blackpool Central   | 339 m (V)   | A wheel in the middle, a theatre at the head                            |
| Navy Pier           | 1,010 m (V) | Park at the land end, wheel in the middle, hall at the end              |

## Used in the generator

`src/map/coast.ts` makes the stretches, `shore.ts` dresses them, `piers.ts`
builds the piers. Not built: river mouths, spits, dunes, plots with a jetty.

## Sources

- <https://overpass-api.de> (OpenStreetMap data)
- <https://www.mdpi.com/2073-4441/15/23/4068> (shape of a bay)
- <https://icce-ojs-tamu.tdl.org/icce/article/download/3502/3182> (same)
- <https://www.coastalwiki.org/wiki/Embayed_beaches>
- <https://www.coastalwiki.org/wiki/Groynes>
- <https://en.wikipedia.org/wiki/Santa_Monica_Pier>
- <https://en.wikipedia.org/wiki/Brighton_Palace_Pier>
- <https://en.wikipedia.org/wiki/Navy_Pier>
- <https://en.wikipedia.org/wiki/Blackpool_Central_Pier>
- <https://en.wikipedia.org/wiki/Palisades_Park_(Santa_Monica)>
- <https://en.wikipedia.org/wiki/Lands_End_(San_Francisco)>
- <https://en.wikipedia.org/wiki/Stanley_Park>
