# 13 - Visual map measurements (GTA 1 to GTA VI)

Method: whole-map images from the GTA wiki file hosts (gta.wiki; the fandom image CDN was blocked by a Cloudflare challenge, so only gta.wiki copies were used), opened with the Read tool, measured by eye against a known sheet size. Patterns only, nothing copied.
Confidence: **M** = measured from the image against a known scale, **E** = estimated (low precision, +/- 30 %).
Reading error: one displayed pixel is 0.5 m to 11 m depending on the map, so block sizes under ~40 m and road widths are drawn widths (stylised, usually exaggerated) not real widths.

Downloads (all in own dirs): `/tmp/crime-or-die/maps/w-gta1`, `w-gta2`, `w-gta3`, `w-vc`, `w-sa`, `w-gta4`, `w-gta5-county`, `w-gta6a` (plus `w-gta5-city`, `w-gta6b` downloaded, not opened). The dirs `maps/gta1` ... `maps/gta6` hold failed downloads (Cloudflare HTML page, never opened or run); ignore them.

Legend for sketches: ~ water, D downtown, p poor dense, r rich, s suburbs, P park, B beach, K port/docks, I industry, A airport, ^ hills, f forest/farm, d desert, = highway, # bridge, c river/channel. Each sketch is 12 columns x 8 rows over the whole image.

---

## 1. GTA 1 - Liberty City (level 256x256 tiles, ~1 km per side)

Scale used: 4096 px image = 256 tiles = ~1 km, so 1 px of the 1932 px view = ~0.52 m. (M for the pixel measure, E for the 1 km claim.)

- Blocks: SE grid 100-130 m square (M); NE downtown-like blocks 130-155 m (M); SW residential 80-100 m (M); a big avenue grid, one tile = ~4 m.
- Roads: widest E-W avenue ~26 m (50 px), normal streets ~13 m (25 px), service lanes ~6 m (M).
- Coast: a straight 45-degree diagonal coast made of stair steps, with 3 inlets/channels cut into it. Smooth in shape, pixel-jagged at tile level.
- Land / water: ~50 % land, 50 % water (water is one big empty block on the west) (M).
- Park: one park of ~300 x 350 px = ~160 x 180 m, about 8 % of land (M). Zero beach, a few green strips.
- Dense core: the NE corner and the SE block grid are the dense parts, ~70 % of land.
- Highways: none; two thick avenues (one E-W, one N-S) cross each other like a plus.
- Bridges: 3 short ones (~100-150 m at 0.52 m/px: 200-300 px) over channels, plus 2 rail lines on stilts.
- Port/airport: no airport; docks on the west coast edge and a pier on the north. Channels run NE-SW between three land strips.

```
~~~~~~~~ssDD
~~~~~~sppDDc
~~~~sPPppDD=
~~~psPPPcrpp
~~=====D====
~~ppcc=ppppp
~pppc#=rppDD
~Kpp~c=pppDD
```

## 2. GTA 2 - Downtown District (768 px = ~1 km, 1 px = ~1.3 m)

- Blocks: inner blocks 60-80 px = 80-100 m (M); arterial ring grid 100-130 px = 130-170 m (M); big civic/industrial lots up to 200 m.
- Roads: arterials 12-16 px = 16-20 m, side streets ~8 px = 10 m (M). Two nested rings of arterials around the centre, crossed by 2 N-S and 2 E-W spines.
- Coast: only the edges touch water (~5 % of the image), straight cut with small docks/slips on the south edge.
- Land / water: ~95 % land (M).
- Park: ~3-4 % (small courtyards, one plaza pool). Rich corner (NW, brown brick) ~8 %. Industry ~15 % (E and S). Everything else dense (~70 %).
- Highways: none; the ring arterials act as the fast road. Bridges: 0. Airport: none. Port: south edge. Rivers: none.

```
rrrr~DDpIIpp
rrrrDDDpppIp
rrDDDDDppppp
ppDDDDDDpppp
ppppDDDDIIpp
pppIIpDDIIpp
pppIIIppIpss
~KKpIIppp~KK
```

## 3. GTA III - Liberty City (4 km radar sheet; 1769 px wide image, ~2.26 m/px)

Scale used: sheet ~4 km across the 1769 px width, so ~2.26 m/px (E: the image is a fan composite, not an exact radar render, but island lengths come out at a believable 2.2-2.4 km).
Three islands west to east: Shoreside Vale (hills, airport), Staunton (middle), Portland (east).

- Blocks: Portland 135 x 160 m (M); Staunton downtown 135-150 m; Staunton south (diagonal avenues) 270-340 m (M); Shoreside Vale: sparse, 100-200 m blocks plus one airport ~1.0 x 0.7 km (E).
- Roads: avenues 28-32 m drawn (12-14 px), side streets 15-18 m (M). Roads curve at the edge of each island and run as a loop (rim road).
- Coast: smooth to bays: blobby island outline, one pier comb, hills at the NW. Straits 560-900 m wide (M).
- Land / water: ~32 % land, 68 % water of the 4 x 4 km sheet (about 5 km2 land) (M/E).
- Share of land: dense core ~35 %, residential ~25 %, park ~5 % (stadium and park in Staunton), industry/docks ~10 %, hills/forest/airport ~25 % (E).
- Highways: no highway class. A rim road on each island and one straight E-W road across every strait.
- Bridges: 2 big ones, ~610 m (Callahan, Portland-Staunton) and ~750 m (Shoreside-Staunton) (M); 2 tunnels from the north (E, ~400 m).
- Airport SW (Shoreside Vale, south part); docks on the east side of Staunton and the SE tip of Portland; strait/channel runs N-S between islands, 560-900 m wide.

```
~ffff~~~~pp~
~fpp^~PDDppp
~fp^###sDDpp
~AAA~ppsK##p
~AAA~~ppp~pK
~~~~~~ppp~~K
~~~~~~pp~~~~
~~~~~~~~~~~~
```

## 4. GTA Vice City mainland (4 km sheet, 3660 px, 1 px of the view = ~2.07 m)

Scale used: ~4 km square, island is 3.9 km long and 1.8 km wide (M, matches the known ~4 km radar).

- Blocks: downtown 125-200 m, residential (Little Havana side) ~200 m, beach strip lots long and thin 60 x 250 m (M/E). Few real blocks; a spine plus clusters.
- Roads: Ocean Drive spine ~29-37 m drawn, side streets ~17 m (M). It is one long N-S coastal trunk that has most junctions on its west side.
- Coast: smooth to gently bay-like; the east coast is a nearly straight line, the west has a long beach and a round bay/island at the NW. Jaggedness: low.
- Land / water: ~24 % land, 76 % water on the sheet (about 3.9 km2) (M).
- Share of land: dense core/downtown ~20 %, residential/commercial ~35 %, park/golf green ~15 %, beach ~5 %, airport ~15 % (SW), docks ~5 % (E).
- Highways: one coastal trunk (N-S) and 3 spurs east to the second island; no ring.
- Bridges: 3 to the east island, 90 px/200 px/130 px = ~190 m, ~410 m, ~270 m (M).
- Airport in the SW (about 1.6 x 1.0 km with 2 runways, one running out to sea); port at the south tip; beach on the west edge of the north half.

```
~~~~~Prrs=~~
~~~~Bsspp=#~
~~~~Bpppp=~~
~~~~ppDDp=#~
~~~ppDDDp=~~
~~AAAppDp=~~
~~AAAPppp=#~
~~AAAPpKKK~~
```

## 5. GTA San Andreas (6 x 6 km, 1932 px view, ~3.1 m/px)

Scale used: 6000 m / 1932 px = 3.1 m/px (M).

- Blocks: Los Santos (SE) downtown 125-155 m, residential/Ganton 60-125 m; San Fierro (W) 155 m on steep slopes; Las Vegas (NE) strip blocks 190-310 m (M).
- Roads: freeways ~25 m (8 px drawn), main streets ~12-15 m, country roads ~8-10 m, dirt ~4 m (M/E).
- Coast: bay and lake heavy: a big central bay and 3 lakes/reservoirs, smooth shoreline with two large bays. Jaggedness: medium (rolling, not fractal).
- Land / water: ~70 % land, ~28 % water (M).
- Land use: cities ~25 % of the sheet (LS 9 %, LV 11 %, SF 4 %, towns 1 %), countryside/forest ~35 %, desert ~12 %, hills/mountain (Chiliad, SW) ~10 %, beach ~2 %, parks inside cities ~1 % (M/E).
- Highways: a loop around Las Vegas (ring), spokes between cities (LS-SF, LS-LV, SF-LV north), a coastal road round Mount Chiliad.
- Bridges: ~6 big ones; Gant (~300-600 m, SF north), 2 at SF bay, 3 smaller (150-300 m) (E). Dams and a causeway as well.
- Airports: one per city (LS south-west of centre by the coast, SF on the bay, LV in the desert at the east edge of the strip). Ports: LS south-east harbour, SF west docks. Rivers: a river of ~100 m wide at the centre, flowing into the bay.

```
ffffddddsDDD
f~#dddd==pAD
Bsppffffd=pp
BDDKc~~ffff=
BprsA~~ffff=
^^f==fffppDp
^^^ffff=DDDr
ffff~~~~IIKK
```

## 6. GTA IV - Liberty City (bounding box ~5.4 x 3.5 km; view 2000 x 1800 px of the 4000 x 3600 image, ~2.1 m/px)

Scale used: height ~3.5 km over ~1650 px, so 2.1 m per displayed px (M). The image crops off most of Alderney on the left.

- Blocks: Algonquin (Manhattan-like) ~105 x 80 m (M); Broker/Dukes residential 105-170 m; Bohan and industrial 150-250 m (M).
- Roads: highways ~18-20 m drawn (8-10 px), avenues ~13 m, streets ~8 m (M).
- Coast: jagged: straight cuts with piers/docks as combs (rectilinear) on Algonquin west and Broker south, with irregular rocky coast on Bohan and Dukes east. Jaggedness: high at docks, medium elsewhere.
- Land / water: ~45 % land, ~55 % water (M); about 7 km2 land.
- Land use: dense grid ~45 %, residential ~25 %, industry/docks ~12 %, park ~3 % (Middle Park 0.2 km2), airport ~6 %, other ~9 % (E).
- Highways: a loop highway round Algonquin and a second loop round east Dukes/Broker (ring per island), joined by bridges: "ring per island + bridges" pattern.
- Bridges: ~8 crossings of 400-760 m (M): Algonquin-Broker 3 (~400 m, ~710 m, ~760 m), Algonquin-Bohan ~630 m, Alderney links 2 x ~420 m, Bohan-Dukes ~520 m.
- Airport: far east (Dukes/Francis Intl), triangular, ~0.9 x 1.0 km. Ports: Algonquin west docks, Broker south docks, Bohan north docks. East River between Algonquin and Broker is 380-630 m wide, ~2.1 km long.

```
~~~~pppIss~~
~ppD##pppIK~
~pPPDccc~ppA
~pDDDcc~=pAA
KpDDDc##pDAA
KppDD~~~ppIp
~ppDD##=pps~
~~sK~~~~ps~~
```

## 7. GTA V - Los Santos County satellite (sheet ~8 x 12 km, ~48 km2 land; this image covers the south part, 4800 px, ~4.1 m/px view)

Scale used: 8 km across the 1932 px view = 4.1 m/px (E; the whole 8 x 12 km sheet was not available as one image, so this is the Los Santos County square. The LS city close-up was downloaded but not opened).

- Blocks: downtown 160-220 m, Rockford/Vinewood 160-185 m, Vespucci canal blocks 100 x 200 m, East LS/Cypress industrial lots 250-400 m (E).
- Roads: freeways ~22 m with large stacked interchanges, arterials 12-14 m, hill roads 6-8 m (E).
- Coast: smooth with long beach arcs and one bay; the SW peninsula carries the airport; the port is a comb of 3 piers. Jaggedness: low to medium.
- Land / water: ~62 % land on this square (M); roughly 70 % of land is hills, desert and mountain (M).
- Urban: ~22 % of land (E), of which industry/port ~8 %, parks/golf ~2 %, beach ~4 % of the coast (1.5 km strip, 200 m wide, M).
- Highways: a coastal highway (Great Ocean) along the whole west coast, one big freeway arc around the east side going north (>4 km), a tight interchange knot at downtown.
- Bridges: ~1 big one top-left (~650 m, M), canal bridges short (<100 m). Not a bridge-driven map.
- Airport at the SW tip of the city (LSIA, ~1.5 km runway); port S-central; LS River (concrete channel) runs N-S in the east for ~1.6 km (M); canals at Vespucci.

```
~f#^^^^ddd=d
~ff^^^^dd^=^
~f^^rrrr^=^~
~f^rrDDDpp=^
~~BrpDDDpI=^
~BAAppppIIc^
~~AAA~~KKK~~
~~~AA~~~~~~~
```

## 8. GTA VI - State of Leonida (fan map; sheet ~21 x 20 km, 3520 px, ~10.9 m/px view)

Scale used: 21 km over 1932 px = 10.9 m/px (E). Blocks are not visible, so no block numbers (E from a US grid: 160-270 m).

- Coast: very jagged / fractal: barrier islands, mangrove inlets, a chain of keys to the SW, channels cut deep into the land (M). Highest jaggedness of all maps.
- Land / water: land (island plus keys) ~24 % of the sheet, ~100 km2 (E/M). Wetlands and channels add ~12 % of the land area.
- Land use: urban (lilac) ~25 % of land, concentrated on the east coast and around the airport; park/swamp preserve ~3 % in two blocks (SW 2 x 2.5 km, centre-east 1.2 x 0.8 km); the rest is open farm/forest/scrub (E).
- Highways: one N-S trunk along the east side (~10 km), one E-W spur across the middle (~6 km), one causeway to the keys (~3.6 km, bridge-like); no ring. Highways run along the coast and through the urban strip.
- Bridges: 1 long causeway ~3.6 km (E) and many short channel crossings (<200 m, E).
- Airport: inland in the centre-south, 1.5 x 1.7 km, with 2 runways; a second small airfield on the keys. Port: south-east coast. Lake: 1 x 1.3 km in the middle of the north half. Channels: thin turquoise rivers run NW to SE.

```
~~~~~~~~~~~~
~~~~~fff~~~~
~~fff~fB~~~~
~sff===pp~~~
~ffPAAppp~~~
~ssPPKpppp~~
~~sfff~=~~~~
~~sAf###ss~~
```

---

## Summary table

| Map            | Scale used       | Block (m) downtown / res / industry | Road width (m) highway / avenue / street | Land %  | Park % of land   | Industry+port % of land | Dense core % of land | Bridges (count, length)          | Coast                      |
| -------------- | ---------------- | ----------------------------------- | ---------------------------------------- | ------- | ---------------- | ----------------------- | -------------------- | -------------------------------- | -------------------------- |
| GTA 1 LC       | 0.52 m/px, ~1 km | 130-155 / 80-100 / 100-130 (M)      | - / 26 / 13 (M)                          | ~50 (M) | ~8 (M)           | ~5 (E)                  | ~70 (E)              | 3, 100-150 m (M)                 | smooth stair-step diagonal |
| GTA 2 downtown | 1.3 m/px, ~1 km  | 130-170 / 80-100 / 200 (M)          | - / 16-20 / 10 (M)                       | ~95 (M) | 3-4 (E)          | ~15 (E)                 | ~70 (E)              | 0 (M)                            | straight, docks            |
| GTA III        | 2.26 m/px, 4 km  | 135-150 / 135-160 / 270-340 (M)     | - / 28-32 / 15-18 (M)                    | ~32 (E) | ~5 (E)           | ~10 (E)                 | ~35 (E)              | 2 big 610, 750 m (M) + 2 tunnels | smooth/bays, hills         |
| Vice City      | 2.07 m/px, 4 km  | 125-200 / ~200 / - (E)              | - / 29-37 / 17 (M)                       | ~24 (M) | ~15 (E)          | ~5 (E)                  | ~20 (E)              | 3, 190-410 m (M)                 | smooth, long beach         |
| San Andreas    | 3.1 m/px, 6 km   | 125-155 / 60-125 / 190-310 (M)      | 25 / 12-15 / 8-10 (E)                    | ~70 (M) | ~1 in cities (E) | ~5 (E)                  | ~36 (cities) (E)     | ~6, 150-600 m (E)                | bays + lakes, medium       |
| GTA IV         | 2.1 m/px, 3.5 km | 80-105 / 105-170 / 150-250 (M)      | 18-20 / 13 / 8 (M)                       | ~45 (M) | ~3 (M)           | ~12 (E)                 | ~45 (E)              | ~8, 400-760 m (M)                | jagged at docks            |
| GTA V          | 4.1 m/px, 8 km   | 160-220 / 100-185 / 250-400 (E)     | 22 / 12-14 / 6-8 (E)                     | ~62 (M) | ~2 (E)           | ~8 of urban (E)         | ~22 (E)              | ~1 big 650 m (M)                 | smooth + beach arcs        |
| GTA VI         | 10.9 m/px, 21 km | not visible (E 160-270)             | not visible                              | ~24 (E) | ~3 (E)           | ~5 (E)                  | ~25 (E)              | 1 causeway ~3.6 km (E)           | very jagged, keys          |

Ranges across the 3D-era maps (III to V): land 24-70 % of sheet; urban 20-45 % of land; park 1-5 % of land; downtown block 80-220 m.

## Generator rules (numbers to build from)

1. **Block grid:** downtown 80-150 m, residential 90-170 m, industrial 150-400 m, wealthy/suburban 150-310 m. Pick the size per zone from these ranges, not one global value.
2. **Road classes:** 4 widths in a ratio of about 1 : 1.5 : 2.5 : 3.5. Street 8-13 m, avenue 13-18 m, big avenue 26-32 m, freeway ~20-25 m with ramps (drawn widths).
3. **Arterial spacing:** a fast avenue every 4 to 6 blocks (400-800 m). Rings of arterials 1 km apart work in a 1 km level (GTA 2).
4. **Land share:** island maps land 25-50 % of the sheet (III 32, VC 24, IV 45); a mixed map such as SA can reach 70 %. For a 4 x 4 km game: aim for 5-8 km2 land.
5. **Zone shares of land:** dense core 20-35 %, residential 25-35 %, industry/port 8-12 %, park 3-8 % (cities only, one big block + several small), airport 5-15 %, rest hills/forest/farm/desert.
6. **Coast:** 3 types: smooth/diagonal (GTA 1, VC), bays and lakes (III, SA, V), jagged keys (VI). Add piers as 150-250 m rectilinear combs on any port coast. Beach 150-250 m wide, 1-1.5 km long, on the open-sea side.
7. **Islands:** 2-3 land masses of 1.5-2.5 km each, separated by straits 400-900 m wide (III, IV). The straits are the river/channel route and get the bridges.
8. **Bridges:** count 2 to 8 on a 4 km map, length 400-760 m for big ones, 100-300 m for channel hops; one bridge per island pair at least, plus 1-2 tunnels at a map edge.
9. **Highway routing:** choose a pattern per map: coastal trunk (VC, V west), ring per island (IV, SA Las Vegas), spokes between districts (SA), or plus-shaped cross (GTA 1). Do not mix more than 2 patterns.
10. **Airport and port:** the airport takes 1.0-1.7 km along one edge, on a flat peninsula or a map corner (III SW, IV east, V SW, VC SW); the port goes on the opposite side, 0.8 km of comb piers, next to industry.
11. **Rivers/channels:** one main channel 380-630 m wide and 1.5-2 km long between the two main land masses, plus 1 or 2 thin concrete channels (60-100 m) through industry.
12. **Rich areas:** put them on hills or by the park in a corner, 8-15 % of the city; poor dense next to industry and the port.
