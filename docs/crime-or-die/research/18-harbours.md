# Harbours

Study for the map generator, 2026-12-23. How a working harbour looks from above
and what lies behind it.

**V** = read or measured on a source. **I** = inferred or from memory. Measured
on OpenStreetMap (Hamburg, Red Hook) and on aerial photos (Long Beach, Rotterdam,
Newark, Bremerhaven, Belfast); figures from photos are good to about 15%.

## What makes it look real

1. The quay is a straight line with hard corners, 300 to 1,700 m long (V).
2. The coast is a comb: piers and basins with water between them.
3. A container terminal is deep, 350 to 550 m, and mostly full of boxes (V).
4. Cranes ride on one line along the quay, in pairs (V).
5. Stacks of 6 to 9 rows, then a lane. Across the quay or along it.
6. 4 to 6 kinds of terminal along one harbour, never two alike next to each
   other.
7. Rail, a port road, a fence with a gate every 150 to 300 m (I).
8. The street grid changes at the port: small blocks end at the fence.
9. Ships lie along the quay, with tugs and barges between them (V).

## Sizes

| Thing                            | Size                                | Mark |
| -------------------------------- | ----------------------------------- | ---- |
| Quay                             | 750 to 1,750 m                      | V    |
| Berth for one ship               | 250 to 300 m, 150 m for a small one | V    |
| Old finger pier                  | 220 x 100 m, slips of 60 to 100 m   | V    |
| Basin cut into the land          | 440 x 260 m to 655 x 315 m          | V    |
| Breakwater                       | 400 to 800 m, mouth of 200 to 400 m | V, I |
| Strip under the cranes           | 40 to 100 m deep                    | V    |
| Rails of a crane                 | 30.5 m apart                        | V    |
| Cranes in a pair, between pairs  | 25 to 30 m, 70 to 90 m              | V    |
| Block of containers              | 299 x 45 to 55 m                    | V    |
| Container                        | 12.2 x 2.44 m                       | V    |
| Rail yard behind it              | 6 to 20 tracks, 100 to 250 m deep   | V    |
| Coal and ore heaps               | strips of 100 to 170 x 500 to 800 m | V    |
| Oil tank                         | 25 to 90 m across, in walled plots  | V    |
| Old warehouse                    | 30 to 60 x 150 to 300 m             | V    |
| Container ship                   | 100 to 366 x 20 to 51 m             | V, I |
| Bulk ship, tanker                | 150 to 333 x 30 to 60 m             | V    |
| Cruise ship, car carrier         | 362 x 47 m, 199 x 32 m              | V    |
| Trawler, tug                     | 25 to 50 m, 25 to 35 m              | I    |

## From the water inland

| Order                    | Depth or size                | Mark |
| ------------------------ | ---------------------------- | ---- |
| Terminal                 | 100 to 500 m                 | V    |
| Port road                | 20 to 30 m, often with rails | V    |
| Rail yard                | 100 to 250 m                 | V    |
| Fence with gates         | a gate every 150 to 300 m    | I    |
| Truck stops, car parks   | 50 to 100 m                  | V    |
| Warehouses and workshops | 30 x 100 to 60 x 200 m       | V    |
| Bars and shops           | along one street             | I    |
| Workers' housing         | blocks of 60 x 180 m         | I    |
| Old town                 | blocks of 60 to 100 m        | I    |

## From the games

Mostly I. Container stacks work as a maze with lanes of 6 to 12 m. Cranes are
landmarks. A ship you can board is the centrepiece. There is a main gate and a
back way in along the rails. Old piers sit next to one long concrete one.

## Used in the generator

`src/map/harbour.ts`, about two thirds of these sizes. Not built: ships you can
board, ramps between the stacks, locks.

## Sources

- <https://overpass-api.de> (OpenStreetMap data)
- <https://en.wikipedia.org/wiki/Container_crane>
- <https://en.wikipedia.org/wiki/Intermodal_container>
- <https://openjicareport.jica.go.jp/pdf/11818861_02.pdf> (Cai Mep apron)
- <http://www.graduadosportuaria.com.ar/seminario/Ligteringen.pdf> (Amsterdam)
- <https://www.tdx.cat/bitstream/handle/10803/620639/TPTC1de1.pdf> (yards)
- <https://www.marineinsight.com/the-ultimate-guide-to-ship-sizes/>
- <https://gta.fandom.com/wiki/Portland_Harbor>
