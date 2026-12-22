# Crime or Die: map study

The study behind [map.md](map.md), the recipe the map generator will follow
(decision 85). The owner's map decisions that came out of it are 86 to 91:
a random transit mix, island sizes (now decision 138), random hilliness, a river
plus a storm channel, swimming, one airport on the hub. Decisions 134 to 138
refine them. It covers the main GTA maps, real-world urbanism and procedural
generation. Patterns only: our map copies no places, shapes or names
(decision 47).

**Sources and confidence.** Nineteen research reports in
[research/](research/README.md). Wiki sizes are fan estimates and often disagree by
±20%; for GTA VI the reports and fan maps disagree even more. The block, road
and bridge numbers come from a visual study that measured overview maps against
their known scale. Those are marked **M** (measured) or **E** (estimated, ±30%).
GTA IV's bounding box differs between reports, so its M blocks carry about ±15%.
Vice City's M values are weak: its sketch does not match other sources. Drawn
road widths on game maps are stylised and run wide. A plain "V" means GTA V;
only the Source column of section 6 uses V for "verified" and I for "inferred".

## 1. The maps at a glance

| Map (year)       | Area (land)              | Land share                 | Landmasses                           | City share of land                                  | Bridges and tunnels                      | Highway pattern                     | Airport                                                 | Jumps             |
| ---------------- | ------------------------ | -------------------------- | ------------------------------------ | --------------------------------------------------- | ---------------------------------------- | ----------------------------------- | ------------------------------------------------------- | ----------------- |
| GTA 1 (97)       | 3 cities, ~1 km² each    | ~50% M                     | River city: 3 landmasses + islets    | ~100%                                               | 3 short, 100–150 m M; tunnel system      | Two avenues crossing like a plus    | none                                                    | ?                 |
| GTA 2 (99)       | 3 districts, ~1 km² each | ~95% M                     | Districts, water at the edge         | ~100%                                               | 0                                        | Two nested arterial rings           | none                                                    | ? (roads stack)   |
| GTA III (01)     | 8.1 km² (4.4)            | ~32% E of a 4 × 4 km sheet | 3 in a row                           | ~75%                                                | 2 big (610, 750 m M) + a 4-portal tunnel | Rim road per island                 | SW corner, 2 runways, ~1 × 0.7 km                       | 20 (8/4/8)        |
| Vice City (02)   | 9.1 km² (5.6)            | ~24–62%                    | 2 big + 6 islets                     | ~85%                                                | 4 bay crossings; 3 measured, 190–410 m M | One coastal trunk + 3 spurs         | SW peninsula, 2–4 runways (sources differ), ~1.6 × 1 km | 36                |
| San Andreas (04) | 38 km² (31.5)            | ~70% M                     | 1 state, bays, 3 lakes               | ~36% E (3 cities); the sizes in section 2 give ~47% | ~6, 150–600 m E; dams, causeway          | Ring round one city + spokes        | One per city                                            | 70 (51 in cities) |
| GTA IV (08)      | 16 km² (7–8.4)           | ~45% M                     | 4 big + 3 tiny islands               | ~100%                                               | 7 bridges + 1 tunnel, 400–760 m M        | One freeway per island, shore loops | East edge, ~0.9 × 1 km                                  | 50                |
| GTA V (13)       | 76 km² (48)              | ~63%                       | 1 island                             | ~31%                                                | ~1 big 650 m M; tunnels in passes        | Radial spokes, coastal highway      | SW tip, 3 runways 595–740 m                             | 50 (38–40 city)   |
| GTA VI (26)      | ~150–175 km² (85–114) E  | ~24% E                     | Mainland, barrier island, keys chain | ~25%                                                | Causeways, a ~3.6 km chain E             | N–S trunk + E–W spur, no ring       | Inland S, 2 runways, 1.5 × 1.7 km                       | ?                 |

**Scale lesson.** A GTA city island is 1.5 to 2.5 km across, with straits of
400 to 900 m (III, IV, M). That is 10 to 17 residential blocks across. Our 3x
(decision 35) compares with our own mockup, not with GTA, so it does not explain
bigger islands. The owner has since made ours smaller: the hub 5 to 7 km, the
others 3.5 to 5 km (decision 138). Four islands are about 40 to 95 km² of land,
against about 48 km² for GTA V. That is still a lot to fill (pattern 15), so
every island needs its own reason to visit ([map.md](map.md) section 5).

## 2. Per island and per region

| Map   | Island / region               | Size           | Coast                               | Downtown vs coast              | Zoning, centre outward                                        | Roads (blocks M/E)                                                      | Links                                      | Signature feel                 |
| ----- | ----------------------------- | -------------- | ----------------------------------- | ------------------------------ | ------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------ | ------------------------------ |
| GTA 1 | River city                    | ~1 km          | Stair-step diagonal, 3 inlets       | Centre island, mid-water       | Dense core and grid, one park, docks W                        | Blocks 80–155 m; avenue 26 m, street 13 m                               | Bridges, elevated + underground train loop | Dense grid                     |
| GTA 1 | Hill city                     | ~1 km          | Harbour S                           | ?                              | A valley splits it in two; docks S                            | Grid on hills                                                           | One big suspension bridge                  | Hills                          |
| GTA 1 | Beach city                    | ~1 km          | Beaches, waterways                  | Mid-mainland                   | Core, poor ring, rich beach; low density W                    | Grid                                                                    | Train loop                                 | Beach                          |
| GTA 2 | Downtown                      | ~1 km          | Straight, small docks               | Whole district                 | Core 70%, rich corner 8%, industry 15%                        | Blocks 80–170 m; arterials 16–20 m in 2 rings                           | Train                                      | "Looks the same all over"      |
| GTA 2 | Residential                   | ~1 km          | —                                   | —                              | Suburbs, trailer park, parkland ~1/6, dam                     | Belt road wraps the district                                            | Train                                      | Spread out                     |
| GTA 2 | Industrial                    | ~1 km          | Docks                               | —                              | Factories, flats, docks, army base                            | Highest building density                                                | Train                                      | Dense, little water            |
| III   | Industrial island             | ~1.7 km² land  | Cliffs, beach, harbour, piers       | No downtown; dense inland core | Core, mixed, docks and quays                                  | Blocks 135 × 160 m                                                      | Suspension bridge, tunnel, El (3 stops)    | Tight, hills in one district   |
| III   | Commercial island             | ~1.2 km²       | Ocean, marina                       | South                          | Towers S, central park, campus, housing N                     | Blocks 135–150 m; diagonal south 270–340 m; 4-lane expressway W         | Suspension + lift bridge, tunnel, metro    | Long straights; "dull", flat   |
| III   | Suburban peninsula            | ~1.5 km²       | River from a dam                    | none                           | Hill suburbs N, dam, airport S                                | 100–200 m sparse blocks                                                 | Lift bridge, arch bridge, tunnel, metro    | Steepest; river jumps          |
| VC    | Beach strip island            | ~3 × <1 km     | Straight E coast, bay W, marina     | No downtown                    | Strip: beach, low-rise, spine road                            | Lots 60 × 250 m; spine 29–37 m                                          | Bridges via islets                         | Long straights, sea in view    |
| VC    | Mainland                      | 3.9 × 1.8 km M | Smooth, long beach, a round bay     | North end                      | Downtown N, poor middle, airport and base S                   | Blocks 125–200 m                                                        | 3–4 bridges, 190–410 m                     | Variety                        |
| VC    | Islets                        | tiny           | Jetties, channels                   | —                              | Mansions, studio, golf cluster                                | One road each                                                           | Stepping stones                            | Pockets                        |
| SA    | Flat beach city               | ~5 km² land    | Beaches W, port islet S             | Central, inland                | Rich W, poor E, hills N, airport and docks S                  | Blocks 125–155 m core, 60–125 m poor; freeway loop, stacked interchange | Freeways, rail, port bridge                | Storm drain, freeway loop      |
| SA    | Hill peninsula                | ~4.4 km² land  | Bay N, ocean W, wharf               | NE shore by the waterfront     | Downtown, old town, hills                                     | Blocks 155 m on slopes; zig-zag street                                  | Big bridge, road + rail pair               | Cars fly off crests            |
| SA    | Desert city                   | ~5.4 km² land  | Inland; lakes, dam                  | The strip                      | Strip, ring districts, yards at the edge                      | Blocks 190–310 m; freeway ring, central parkway                         | Long spans over a river                    | Flat, long straights           |
| SA    | Countryside                   | ~half the map  | Bays, lakes, mountain coast         | —                              | Forest towns, wooded hills, desert, mountain                  | Two-lane roads wind 1.2–1.5x on purpose                                 | Freeway junctions                          | Long drives, varied            |
| IV    | SE two-borough island         | ~2.6 km²       | Docks combs S, rocky E              | NW shore, facing the hub       | Downtown, housing, flat east with airport                     | Blocks 105–170 m; two expressways, one on the shore                     | 2 bridges to hub, 1 to N island            | Gentlest                       |
| IV    | Central hub island            | ~2.3 km²       | Long, rivers 380–630 m both sides   | South                          | Towers, big central park, housing N                           | Blocks 80–105 m one-way grid; riverside freeways                        | Links to every island + tunnel             | Dense, "slow"                  |
| IV    | North island                  | ~0.8 km²       | Water most sides                    | none                           | Poor dense, industry, housing                                 | Blocks 150–250 m; elevated expressway                                   | Bridge to hub, bridge to SE island         | Few exits                      |
| IV    | West landmass                 | ~2.4 km²       | Port, industry                      | Faces the hub                  | City, housing, industry                                       | Elevated orbital ring road                                              | Lift bridge + tunnel                       | Most jumps (18)                |
| V     | City                          | ~15 km² land   | Beach arcs W, port comb S, canals   | Inland, boxed by freeways      | Downtown; hills N; rich NW; beach W; poor S; port; airport SW | Blocks 160–220 m core, 250–400 m industry; stacked interchanges         | Freeways, a 650 m bridge                   | Concrete river, 38 of 50 jumps |
| V     | County                        | ~33 km² land   | North coast, inland lake            | —                              | Desert, lake towns, farms, mountain, swamp, base              | Few long spines, two-lane links, passes                                 | Coastal highway, tunnel                    | Long chase roads               |
| VI    | Beach city                    | 13–17 km² E    | Mainland, bay, barrier-island strip | Bayfront                       | Beach strip, downtown, port island, suburbs, towns            | Roads ~15% narrower than V; freeways N and S                            | Causeways, port bridges                    | "Kinetic density"              |
| VI    | Keys chain                    | ?              | Low keys, open water                | —                              | Small towns, marinas                                          | One road over repeated bridges                                          | ~3.6 km causeway E                         | No run-off chases              |
| VI    | Marsh, farm belt, north hills | ?              | Swamp, lake, Gulf coast             | —                              | Last town, sugar farms, run-down resort, mountains            | Swamp road, straight farm roads, few hill roads                         | Bridges                                    | Each region a surface          |

## 3. Zoning schematics (measured)

Drawn by the visual study from the overview maps, 12 × 8 cells over each whole
image, same legend, so they compare side by side. Not to scale between maps.
**The Vice City sketch is unreliable:** it shows downtown in the lower half,
but the era report puts it at the north end (section 2). Do not build from it.

```
Legend  ~ water  D downtown  p poor dense  r rich  s suburbs  P park  B beach
        K port/docks  I industry  A airport  ^ hills  f forest/farm  d desert
        = highway  # bridge  c river/channel
```

| GTA 1 river city                                                                                                                        | GTA 2 downtown                                                                                                                          | GTA III                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| <pre>~~~~~~~~ssDD<br>~~~~~~sppDDc<br>~~~~sPPppDD=<br>~~~psPPPcrpp<br>~~=====D====<br>~~ppcc=ppppp<br>~pppc#=rppDD<br>~Kpp~c=pppDD</pre> | <pre>rrrr~DDpIIpp<br>rrrrDDDpppIp<br>rrDDDDDppppp<br>ppDDDDDDpppp<br>ppppDDDDIIpp<br>pppIIpDDIIpp<br>pppIIIppIpss<br>~KKpIIppp~KK</pre> | <pre>~ffff~~~~pp~<br>~fpp^~PDDppp<br>~fp^###sDDpp<br>~AAA~ppsK##p<br>~AAA~~ppp~pK<br>~~~~~~ppp~~K<br>~~~~~~pp~~~~<br>~~~~~~~~~~~~</pre> |

| Vice City mainland                                                                                                                      | San Andreas                                                                                                                             | GTA IV                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| <pre>~~~~~Prrs=~~<br>~~~~Bsspp=#~<br>~~~~Bpppp=~~<br>~~~~ppDDp=#~<br>~~~ppDDDp=~~<br>~~AAAppDp=~~<br>~~AAAPppp=#~<br>~~AAAPpKKK~~</pre> | <pre>ffffddddsDDD<br>f~#dddd==pAD<br>Bsppffffd=pp<br>BDDKc~~ffff=<br>BprsA~~ffff=<br>^^f==fffppDp<br>^^^ffff=DDDr<br>ffff~~~~IIKK</pre> | <pre>~~~~pppIss~~<br>~ppD##pppIK~<br>~pPPDccc~ppA<br>~pDDDcc~=pAA<br>KpDDDc##pDAA<br>KppDD~~~ppIp<br>~ppDD##=pps~<br>~~sK~~~~ps~~</pre> |

| GTA V (Los Santos County)                                                                                                               | GTA VI (fan map)                                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| <pre>~f#^^^^ddd=d<br>~ff^^^^dd^=^<br>~f^^rrrr^=^~<br>~f^rrDDDpp=^<br>~~BrpDDDpI=^<br>~BAAppppIIc^<br>~~AAA~~KKK~~<br>~~~AA~~~~~~~</pre> | <pre>~~~~~~~~~~~~<br>~~~~~fff~~~~<br>~~fff~fB~~~~<br>~sff===pp~~~<br>~ffPAAppp~~~<br>~ssPPKpppp~~<br>~~sfff~=~~~~<br>~~sAf###ss~~</pre> |

## 4. Measured numbers (visual study)

| Map         | Block downtown / residential / industry (m)  | Road drawn width highway / avenue / street (m) | Park % of land | Industry + port % of land | Dense core % of land | Coast                  |
| ----------- | -------------------------------------------- | ---------------------------------------------- | -------------- | ------------------------- | -------------------- | ---------------------- |
| GTA 1       | 130–155 / 80–100 / 100–130 M                 | — / 26 / 13 M                                  | ~8 M           | ~5 E                      | ~70 E                | Smooth stair-step      |
| GTA 2       | 130–170 / 80–100 / 200 M                     | — / 16–20 / 10 M                               | 3–4 E          | ~15 E                     | ~70 E                | Straight, docks        |
| GTA III     | 135–150, south core 270–340 / 135–160 / — M  | — / 28–32 / 15–18 M                            | ~5 E           | ~10 E                     | ~35 E                | Smooth, bays, hills    |
| Vice City   | 125–200 / ~200 / — E                         | — / 29–37 / 17 M                               | ~15 E (golf)   | ~5 E                      | ~20 E                | Smooth, long beach     |
| San Andreas | 125–155, casino strip 190–310 / 60–125 / — M | 25 / 12–15 / 8–10 E                            | ~1 in cities E | ~5 E                      | ~36 E                | Bays and lakes, medium |
| GTA IV      | 80–105 / 105–170 / 150–250 M                 | 18–20 / 13 / 8 M                               | ~3 M           | ~12 E                     | ~45 E                | Jagged at docks        |
| GTA V       | 160–220 / 100–185 / 250–400 E                | 22 / 12–14 / 6–8 E                             | ~2 E           | ~8 of urban E             | ~22 E                | Smooth, beach arcs     |
| GTA VI      | not visible                                  | not visible                                    | ~3 E           | ~5 E                      | ~25 E                | Very jagged, keys      |

Across III to V: normal downtown blocks 80–155 m M, up to 220 m E (V), with two
special areas up to 340 m M; industry 150–250 m M (only IV) and 250–400 m E (V);
urban 20–45% of land; parks 1–5% of land (Vice City ~15% with golf); big bridges 400–760 m; straits 400–900 m; airport 1–1.7 km on one edge;
port 0.8 km of 150–250 m comb piers.

## 5. Topic studies

### Highways

| Pattern             | Seen in                  | What it gives                              |
| ------------------- | ------------------------ | ------------------------------------------ |
| Loop round downtown | SA flat city, V (box)    | A circuit to run in; every spoke reachable |
| Ring per island     | IV, SA desert city       | Orbital escape; shore views                |
| Coastal trunk       | VC, V west coast         | Long straights with the sea in view        |
| Radial spokes       | V, VI, SA between cities | Fast reach to bridges, airport, port       |
| Plus-shaped cross   | GTA 1                    | Simple orientation                         |

- Never mix more than two patterns on one landmass (visual study).
- Linked interchanges sit 300 to 430 m apart in V's core, at 1x scale.
- One fully elevated freeway carries a rail line in its median (V).
- Stacks have 2 to 4 levels (V). From above they read well as stacked ramps.
- Crossings come in pairs, a bridge plus a tunnel (III, IV). They are the chokepoints and the story gates.
- Intercity roads wind 1.2 to 1.5x the straight line on purpose, so the map feels bigger (SA).

### Airports

| Map       | Where                                               | Size and runways                                            | Reached by                    | Gate                            |
| --------- | --------------------------------------------------- | ----------------------------------------------------------- | ----------------------------- | ------------------------------- |
| III       | SW corner of the suburban peninsula, behind a river | ~1 × 0.7 km, 2 runways                                      | Main road, metro stop         | none                            |
| Vice City | Own SW peninsula, beside a base                     | ~1.6 × 1 km, 2–4 runways (sources differ), one into the sea | 4 bridges, road               | Weapons taken at the doors      |
| SA        | City edges; one on an artificial islet              | 2 runways in a U; freeway tunnel under one                  | Freeway                       | 4 stars for an early stunt jump |
| IV        | East edge, water on 3 sides                         | ~0.9 × 1 km                                                 | Two expressway exits + rail   | 4 stars on the runway           |
| V         | SW tip of the city                                  | 3 runways, 595–740 m                                        | Freeway exits, metro terminus | 3 stars in secure zones         |
| VI        | Inland south of the city                            | 1.5 × 1.7 km, 2 runways                                     | Freeway                       | ?                               |

Pattern: a coast or corner, a flat peninsula, runways along or into the water,
one road and one rail link, and a heat gate on the runway.

### Transit and the underground

| Kind             | Where used                                                    | Worked                                                             | Criticised                                             |
| ---------------- | ------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------ |
| Elevated         | GTA 1, III (one island), IV outer islands, VI                 | A landmark seen from the street; cheap                             | —                                                      |
| Metro            | III (4 stops), IV (26 stops, ~65% underground), V (~10 stops) | Links islands and the airport; on foot an escape route in IV and V | "Almost useless"; too few stops; a cutscene ride (III) |
| Regional rail    | GTA 1, SA, VI                                                 | A rideable loop; drivable in SA                                    | Slow                                                   |
| Trams, cable car | SA, V                                                         | Street life                                                        | Rarely rideable                                        |
| Ferry            | VI (claimed)                                                  | Island hop                                                         | —                                                      |

- IV's tunnels can be walked. Police follow only if they saw you go in (V).
- V's unfinished tunnels are used on foot and on bikes to lose the police.
- Riding helps you escape at low wanted levels. At high levels trains skip your stop (IV).
- **For a top-down view**, the underground is invisible and needs its own view. Elevated rail is seen for free.

### Countryside and mountains

| Map                   | Rural share of land     | What is there                                                          | Used for                                          |
| --------------------- | ----------------------- | ---------------------------------------------------------------------- | ------------------------------------------------- |
| GTA 1, 2, III, VC, IV | none                    | City density instead                                                   | —                                                 |
| SA                    | ~half                   | Forest towns, wooded race hills, desert, ~500–800 m mountain, dam      | Long drives, varied terrain, town police stations |
| V                     | ~70% (outside the city) | Desert, inland lake towns, farms, mountain with cable car, swamp, base | Long chase roads; called "empty" by some          |
| VI                    | most                    | Marsh, sugar farms around a lake, run-down resort, northern mountains  | Each region a surface and a speed                 |

Pattern: the countryside works only with destinations, such as towns, a lake or
a mountain. The hills sit at the edge, away from the flat downtown.

### Water

| Topic             | Finding                                                                                                                                                                                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Splits            | Every map splits its land into 3+ parts, each pair joined by at least one bridge.                                                                                                                                                                     |
| Bridge kinds      | Suspension (the long icon), lift (can close), low arch or causeway (short), tunnel (passes police roadblocks).                                                                                                                                        |
| Coasts            | Leisure side: beach, pier, marina. Working side: cargo port, docks, industry.                                                                                                                                                                         |
| Rivers, channels  | A concrete storm channel below street level, drivable, used to lose pursuers (SA, V). One main channel of 380–630 m between landmasses (IV, M). Thin concrete channels through industry, 60–100 m as a rule of thumb (E; no map section measured it). |
| Canals and islets | Canals cut a beach district into islets (VC, V). Rich islets with jetties near downtown (VC).                                                                                                                                                         |
| Lakes             | An inland lake or dam gives the countryside a destination (III, SA, V, VI).                                                                                                                                                                           |
| Boats             | Shortcuts and escapes; police boats in IV.                                                                                                                                                                                                            |
| In the water      | GTA 1 and 2: death. III and VC: health drain. From SA: swimming, cars sink.                                                                                                                                                                           |

## 6. Real-world urbanism (what a generator can encode)

| Topic             | Rule                                                                                                                                                                                           | Source                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| City model        | Multiple nuclei fits a harbour city best: CBD, port, airport and secondary centres, each with its own gradient. Sectors run along rail and arterials. Rings serve only for density and height. | Harris & Ullman, Hoyt, Burgess (V) |
| CBD               | Within 0.5 to 1.5 km of the original harbour, on the sheltered coast.                                                                                                                          | I                                  |
| Port and industry | In the lee, on deep sheltered water (bay or river mouth). Industry on flat low ground beside it, downwind. Old docks near the CBD turn into mixed use.                                         | I                                  |
| Crossings         | Bridges at the narrowest crossing, on the CBD axis. A bridge head becomes a nucleus.                                                                                                           | I                                  |
| Wealth            | The rich take high ground, upwind, with views. Industry and cheap housing take the low ground.                                                                                                 | I                                  |
| Land use          | Residential 30–40%, roads 20–33%, industry 5–10%, parks 5–8%, commercial 4–5%.                                                                                                                 | V                                  |
| Street eras       | Organic core by the harbour, Victorian grid in the inner ring, curvy garden suburbs in the middle, cul-de-sacs outside, freeways at the old city edge.                                         | I                                  |
| Blocks            | Walkable 60–120 m. Downtown 60–120, inner 80–150 × 150–250, suburb 120–250 × 200–400, industry 200–500+.                                                                                       | V/I                                |
| Street widths     | Local 15–18 m, collector 18–26 m (every ~400 m), minor arterial 24–30 m (0.4–0.8 km), major arterial 30–40 m (≥ 0.8 km), freeway 50–100 m (interchanges every 2–5 km).                         | V/I                                |
| Transit           | Tram and bus stops 300–600 m apart; metro 700–900 m in the city, ≤ 2.4 km on average. Radial lines to the CBD with a cross-link or loop. Underground in the core, elevated outside.            | V/I                                |
| Density           | Falls exponentially from the centre, with a small dip at the very centre; secondary peaks at nuclei.                                                                                           | V                                  |
| Height            | Core 15–60 storeys, CBD edge 8–20, transition 4–8, inner residential 3–6, suburb 1–2, industry 1–3 with big footprints. Spikes at nuclei and stations reach ~50% of the CBD height.            | I                                  |
| Parks             | One central park of 1–3% of the city; linear parks 30–150 m wide along rivers and coast; neighbourhood parks within 400 m of homes; squares every 3–5 blocks.                                  | I                                  |

## 7. Procedural generation

| Stage         | Best fit for us                                                                                                            | Speed in a browser (inferred) | Main failure modes                                          |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ----------------------------------------------------------- |
| Coast         | Authored shape mask (3–6 lobes) + domain-warped noise + smoothing; carve a bay on the chosen side; anchors for bridge ends | 50–150 ms                     | Generic blobs, filled bay mouths, stray islets              |
| Terrain       | One hill zone mask at an edge; thermal + a few stream-power erosion passes                                                 | 0.2–0.6 s                     | Hills everywhere; particle erosion is slow and seed-fragile |
| Rivers, lakes | Priority-flood fill, D8 flow, accumulation; force one river through the city as a spline                                   | 30–100 ms                     | Rivers stuck in hollows, parallel streams on flats          |
| Coast types   | Classify by slope and wave exposure: beach, cliff, quay, marsh                                                             | < 100 ms                      | —                                                           |
| Highways      | A* over a cost field between planned hubs, ring and spoke templates, bridges at planned points                             | 10–100 ms per path            | Grid-aligned paths (smooth them)                            |
| Streets       | Tensor field (coast, river and highway alignment + radial at downtown), traced per class                                   | 0.1–1 s                       | Odd junctions at degenerate points; gaps                    |
| Cleanup       | Snap ~15 m, merge, min angle ~30°, prune stubs, add loops with a connector pass                                            | ms                            | Dead ends, slivers of road                                  |
| Districts     | Nuclei placed by rules, distance fields, Lloyd-relaxed Voronoi wards (20–60)                                               | 10–50 ms                      | Blobby wards that ignore roads                              |
| Lots          | OBB recursive split with minimum frontage, then a repair pass                                                              | 50–300 ms                     | Slivers, landlocked lots                                    |
| Buildings     | A footprint grammar per zone (rectangle, L, U, courtyard, podium + tower, warehouse row) and a height from land value      | ms                            | Repetition                                                  |

Speeds are guesses for **one pass over one island**; the coast and terrain rows
assume a 7.7 km grid. One pass: an estimated 1 to 3 s. No source gives a
benchmark. Up to 4 islands with full retries would take far longer, so
[map.md](map.md) section 10 retries single stages of single islands. The lots
report's 10,000 to 40,000 lots of 100+ m is too high: at most about 2,500 fit on
5 × 5 km and 4,900 on 7 × 7 km. Seeded reproducibility needs a seeded PRNG with one
named stream per stage, sorted iteration, index tie-breaks, no engine-dependent
maths in hashed data, and a generator version stored with the run.

**Scoring a map automatically.** These are the research reports' own guesses.
The values to build from, adapted to our scale, are in [map.md](map.md)
section 11.

| Check               | Target                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Landmass count      | Exactly the islands asked for; no islets under 0.05 km²                                                            |
| Harbour             | Mouth 150–600 m (ours: 300–500 m, hub 400–800 m), enclosure > 0.6, low wave exposure                               |
| Strait width        | Within the range set (ours: 0.8–1.5 km)                                                                            |
| River               | Reaches the sea; crosses the city                                                                                  |
| Road connectivity   | One component per island; islands joined                                                                           |
| Detour ratio        | 1.15–1.4 over random point pairs. Not Boeing's circuity, which works per street segment (1.01–1.15 in real cities) |
| Dead-end share      | 5–15%                                                                                                              |
| Junctions           | Mostly degree 3 and 4; none under 30°                                                                              |
| Chase loops         | Several loops of 600 m–2 km per district (too weak for us: one block already passes)                               |
| Straight runs       | Some ≥ 150 m per district                                                                                          |
| Dead zones          | < 3% of land farther than X from a road                                                                            |
| Orientation entropy | Mid-range: not a pure grid, not chaos                                                                              |
| District balance    | Σ abs(share − target) / 2 < 0.05                                                                                   |
| Lots                | 0 landlocked, 0 slivers after repair                                                                               |
| Repetition          | Top footprint template < 25%; no run of 3 identical neighbours                                                     |
| Landmarks           | One per district, visible, ≥ 600 m apart                                                                           |
| Park access         | > 80% of homes within 400 m of a park (ours: 600 m, for 3x lots)                                                   |

## 8. Recurring patterns

| #   | Pattern                                                                                                                                  | Seen in                |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| 1   | Water splits land into 3+ parts. Every link is a bridge or tunnel and a chokepoint.                                                      | all                    |
| 2   | Downtown is usually central or faces the neighbour island across the water. Exceptions: GTA 1's northeast corner, Vice City's north end. | most                   |
| 3   | Two coasts, two jobs: leisure (beach, pier, marina, rich) and working (port, docks, industry).                                           | III, VC, SA, IV, V, VI |
| 4   | Wealth by direction: rich hills and coast one way, poor dense blocks toward the port.                                                    | SA, V, VI              |
| 5   | One or two highway patterns per landmass: loop, ring, coastal trunk or spokes.                                                           | SA, IV, V, VI          |
| 6   | Crossings in pairs of different kinds: bridge + tunnel, suspension + lift.                                                               | III, IV, SA            |
| 7   | One off-grid fast lane: a concrete channel, river or rail corridor across the city.                                                      | SA, V                  |
| 8   | The airport on a flat coastal corner or peninsula, 1–1.7 km, runways along or into the water.                                            | III, VC, SA, IV, V     |
| 9   | Elevated rail as a landmark; underground metro to link islands and the airport.                                                          | GTA 1, III, IV, V, VI  |
| 10  | One signature feel per island: tight, straight, hilly, long and flat.                                                                    | III, SA, VI            |
| 11  | Jumps where you already drive: piers, channel banks, roofs, crests, construction, airport, port. 60–80% in the city.                     | VC, SA, IV, V          |
| 12  | The countryside needs destinations: a town, a lake, a mountain.                                                                          | SA, V                  |
| 13  | Tiny islets as single pockets: mansions, a lighthouse, a statue.                                                                         | VC, IV                 |
| 14  | Hills are rare, at the edge, never downtown.                                                                                             | III, SA, V, VI         |
| 15  | Size is not the goal. The smaller, denser maps are praised. Empty space, and a core clogged with traffic, are criticised.                | III, SA vs V, VI       |

## 9. What makes a good map: rules

1. **Dense centre, purposeful edge.** Keep the city compact. Everything outside it has a job and a destination.
2. **Two coasts, two moods,** on opposite sides of each island.
3. **Wealth by direction:** rich on high ground and the leisure coast, poor and dense toward the port.
4. **At most two highway patterns per island,** linked to every crossing, the port and the airport. (Our islands draw from 5 skeletons, decision 136.)
5. **Every crossing is a chokepoint, and every chokepoint offers a choice:** two links of different kinds per island pair, plus water.
6. **One off-grid fast lane per island:** a channel or a river from the hills through the city to the port.
7. **Long straights end in a choice:** a bridge, a tunnel, an interchange or a jump.
8. **A landmark per district,** visible and nameable from above.
9. **Jumps where you already drive,** most of them in the city.
10. **Height is rare,** in one zone at the edge.
11. **Islets as pockets,** each with one special place.
12. **Transit you can see from above, or a metro with enough stops.** A metro with few stops or a cutscene ride feels useless. (Our map mixes trams, express and metro at random, decision 86.)
13. **No dead zones, no monotony:** blocks per zone within a range, a mix of street eras, a road everywhere.
14. **The core must flow:** traffic and street width must never block a chase downtown.

## Sources

The full reports are in [research/](research/README.md).

They cover: a first round per
game; transit and metro; airports, highways and countryside; water; 2D era and
VI; III era; HD era; visual measurements; urbanism; procedural survey;
coastline and terrain; road networks; districts, lots and buildings. Their
cited sources include Grand Theft Wiki, WikiGTA, gtamap.io, gtatoday.com, GTA
Forums area counts, Parish & Müller 2001, Chen et al. 2008, Lechner et al.
2004, Galin et al. 2010, Vanegas et al. 2012, Boeing 2019, Red Blob Games
mapgen2 and mapgen4, Watabou's generators, and US planning standards.
