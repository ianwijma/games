# Map study: GTA 1, GTA 2, GTA VI

(Full researcher report, verbatim. Agent: architect -> researcher: 2D era and VI deep map study.)

**Not done:** I could not look at map images. My tools return text only, so the geometry below comes from wiki and guide text. Anything about road width, block size or ramps is I or G, not measured. Looking at gtamap.io/gta-1-map and gtamap.io/gta-2-map by hand would close that gap.

**Scale assumed:** each GTA 1/2 level is 256×256 tiles (V). gtatoday.com gives GTA 2 as about 1 km² per district (V). That makes one tile about 3.9 m (I), roughly one car length.

## GTA 1 (1997): three cities, two levels each

Each city has its own 256×256 map (V). gtaside.com calls them "flat grids" (V). Level one of each city unlocks level two, in the order Liberty City, San Andreas, Vice City (V).

**Liberty City** (New York)

- **Layout (V):** A Manhattan-like central island with a big park ("Park") in the middle. Smaller river islands are Law Island and Nixon Island. Two mainlands sit east, a big one southeast and a smaller one northeast. New Guernsey is the west/northwest landmass.
- **Districts (V):** 14 to 20 depending on the wiki.
  - Central Island: Island City, Island Heights, No Law, Park.
  - East: Ardler, Brocklyn, Brocklyn Docks, Estoria, Kings, Tellberg.
  - Northeast: Brix, Island View.
  - West: Guernsey City, Eaglewood, Hackenslash, Fort Law, Schlechberg.
- **Roads (V/I):** Bridges are the main links between landmasses. Wikipedia also mentions an underground tunnel system (V). I assume a plain orthogonal grid with 1 to 3 tile roads (G).
- **Transit (V):** An elevated and underground looping train line.
- **Density (V):** gtamap.io calls it the densest of the three. Greenery is sparse apart from the central park.
- **Chase loops (I):** Bridge pairs between islands, plus the train loop.

**San Andreas** (San Francisco)

- **Layout (V):** Two landmasses. 16 of 17 districts are on the northern one. Aye Valley runs east-west through the middle. Hill districts (Telephone, Wood and Soviet Hill) sit north of it. Docks line the southern shore, with Marina and Sailor's Wharf south. Sunview is alone on the south/southeast landmass.
- **Bridge and slopes (V):** One red Golden Gate-style bridge. The layout does not match real San Francisco and "faces the wrong direction".
- **Transit (V):** Trams are decoration only. There is no usable train.
- **Terrain (I):** The hills are probably shown by names and tile art, not true height (G).

**Vice City** (Miami)

- **Layout (V):** A big mainland, a small peninsula and an island, with a looped train through both. An army-base island lies south of Vice Beach. There are 10 districts, the fewest. The city core is mid-mainland and the west end is low density (V).
- **Coast (V):** Beaches and hotels line much of the shore.
- **Wiki note:** The source page contradicts itself on compass directions, so treat them as unreliable.

**GTA 1 lessons (I):**

- A central island with a park inside a ring of water is easy to read.
- 2 to 3 landmasses linked by a few bridges create chokepoints.
- A train loop gives a second route.

## GTA 2 (1999): Anywhere City, three districts

Each district is 256×256 with about 1 km² (V). They unlock Downtown, then Residential, then Industrial (V). Each has its own gangs, phones and garages (V). Totals across all three: 52 neighborhoods, 17 train stations, 22 garages, 15 hospitals, 10 police stations (V, gtatoday).

**Downtown**

- **Layout (V):** The densest core, with the most sidewalk coverage. It is surrounded by water and has some older docks.
- **Neighborhoods (V):** Altamount, Avalon, Flotsam, Fruitbat, Funabashi, Omnitron, Shiroto, Sunnyside, Ukita, Zarelli.
- **Landmarks (V):** Office towers, a university, a main church, casinos, Sunnyside Asylum, Zaibatsu HQ (sources disagree on whether it is here or in Residential).
- **Grid (V):** A GTAMP thread says the layout looks the same all over, with two large road squares visible on the minimap. The Loonies area is the only distinct section.
- **Police (V):** SWAT is the top response.

**Residential**

- **Layout (V):** More spread out, with suburbs, apartments, trailer parks and parkland covering about 1/6 of the map. It has 15 neighborhoods and is split into at least 3 sections.
- **Landmarks (V):** The Mall, Alma Mater prison, Scientist Research Center (SE), Redneck trailer park (NW edge), The Village (NE), a hydro dam (H2000 power station in Xenoton).
- **Police (V):** The FBI is the top response.

**Industrial**

- **Layout (V):** The highest building concentration and the least open water. It has 14 neighborhoods and is also split into at least 3 sections.
- **Landmarks (V):** Docks (Azeri Heights, Lubyanka), a sewage plant, a construction yard, DeCon Labs, an army base, and Mad Island (the name hints at water).
- **Police (V):** The army is the top response.

**Elevation:** Roads were stacked and each layer drawn separately (V). Ramps and stunt jumps are not in my sources (G).

**Reception (V):** Critics found the graphics plain. Top Gear (2026) called the city "Gotham meets Blade Runner" and praised the non-linearity.

**GTA 2 lessons (I):** The mood comes from three 1 km² zones with different density, not from one big map. Landmarks work as gang territory anchors. Districts sit in 3 blocks with a distinct character each.

## GTA VI: Leonida

All sizes are fan estimates. Rockstar gives ratios only.

**Whole map**

- **Size:** Rockstar's Rob Nelson: about 2× GTA V and 3× RDR2 (V, via secondary reports). Land is about 84 to 86 km² (community map and leak, V). One post-launch estimate is 175 km² total, about 114 km² land (V). The sheet is about 21×20 km and roughly half is water (V).
- **Compression:** Regions sit only 2.6 to 3.6 "city widths" from Vice City, compared with 13 to 125 in real Florida (V).
- **Traversal:** About 25 to 30 minutes from the Keys north to the map's top (V, SVG).
- **Built-up area:** 21.1 km², versus 12.2 km² in GTA V (V).
- **Road signs:** US 35, I-97, I-404 and I-397 (V). There is no single ring highway (V).
- **Road width:** Vice City roads are about 15% narrower than GTA V's (V).

**Vice City** (east/southeast coast, Vice-Dale County)

- **Size:** About twice Los Santos. Measured figures are 16.6 vs 9.1 km² and 13.0 vs 10.8 km² (V, disputed boundary).
- **Shape:** A mainland core, then Catalan Bay, then the barrier-island strip of Vice Beach (Ocean Beach and Washington Beach) (V).
- **Downtown:** Skyscraper core on the bayfront, with Sahara Arena and Shoreline Marina (V).
- **Districts (V):** Downtown, Little Cuba, Salton, Rockridge, Crosstown, Balsero, Bayside, Decor District, Tequesta, Stockyard.
- **Airport (V):** VCIA sits west/southwest of downtown, grid H6.
- **Port (V):** Port Vice City is an island south of I-397, joined to downtown by bridges.
- **Islands (V):** Starfish and Waxman sit along mid-bay causeways.
- **Highways (V):**
  - I-404 runs north out of the city.
  - I-97 runs south through Hamlet and Grassrivers to the Keys.
  - The Keys Causeway runs south from the city.
- **Transit (V):** 26 lines of Metromover, metro, tram, commuter rail and bus. Tequesta has a metro station.
- **Height and density (V):** Dense skyline on the mainland and low pastel Art Deco on the beach strip. There is no numeric gradient (G). Rockridge, Crosstown and Tequesta form the dense commercial zone.
- **Terrain (I):** The terrain is flat, as in Miami. The only hill mentioned is a hillside Vice City sign near the airport.
- **Praise (V):** "Best map in video game history" (SVG), "kinetic density" (New Yorker), "implied expansiveness" (Fraser).
- **Criticism (V):** Rush-hour traffic makes driving near downtown almost impossible (SVG). Cubed3 said the size can be tedious. Jeuxvideo called the gang hideouts formulaic.

**Regions** (all positions V unless marked)

- **Leonida Keys:** The southern chain, linked by long bridges and a single linear road. Key Lento is a landmark. Seaplanes, diving and boat parties.
- **Grassrivers:** Everglades marsh, south/southwest of Vice City, large. Sawgrass, mangroves, jetties. Hamlet is the last town. Watson Bay is on the northwest edge. Estimated land is 84 km² without it and 108 km² with it (V).
- **Ambrosia:** Central, around Lake Leonida. Sugar country, cane fields, the Allied Crystal refinery, farm towns.
- **Port Gellhorn:** Northwest Gulf coast, the "forgotten coast". Motels, the Gellhorn raceway, Draper Island.
- **Mount Kalaga:** The northern border. Mountainous, with few towns or roads. Off-road trails and wildlife.
- **Counties:** Five: Vice-Dale, Kelly, Mariana, Leonard, Lummox (V, Wikipedia and Wccftech).

## Generator patterns

**Units** (1 tile = 3.9 m)

| Element      | Value                                    | Basis       |
| ------------ | ---------------------------------------- | ----------- |
| Small level  | 256×256 tiles, about 1 km²               | V (GTA 1/2) |
| Local street | 2 lanes, about 6 to 8 m, 2 tiles         | G           |
| Arterial     | 4 lanes, about 14 m                      | G           |
| Block        | 60 to 100 m, about 16 to 25 tiles        | G, I        |
| Highway      | 6+ lanes, about 25 m, elevated or ringed | G           |

**Rules**

1. **Zones:** Split the map into 3 distinct zones of about 1 km² (GTA 2). Order them dense core, mixed, industrial.
2. **Water:** Core surrounded by water on 2 or 3 sides, with one park or lake pocket. About 1/6 of Residential is parkland.
3. **Islands:** 1 central island plus 2 to 3 small islands and 2 landmasses (GTA 1 Liberty). Link each landmass with at least 2 bridges. A single bridge makes a chokepoint, and 2 or more makes a chase loop.
4. **Grid:** Mostly orthogonal, with one or two district-level breaks. Downtown gets two big road squares. Add "distinct section" patches such as an asylum area.
5. **Density:** Heights fall from the core outward. Suburbs about half the density, trailers and parkland at the edges, industry on the docks.
6. **Landmarks:** Place 3 to 5 per zone at the corners and edges, as gang territory anchors.
7. **Transit:** Add one train loop for a second route. Space stations about 150 to 200 tiles apart on a 256 map (G).
8. **Airport:** Put it on the opposite edge from the port.
9. **Highway:** Skip a ring highway. Use 2 or 3 radial highways from the core with bridges to the outer areas.
10. **Scale:** Sources suggest 8 to 25 km² built-up area (V for GTA V and VI) with 40 to 55% water. Keep nearby areas within 3 city widths.
11. **Elevation:** Fake slopes by district names or tile art, as in San Andreas. Treat height as optional (G). GTA 2 has stacked layers, so use 2 levels at most (I).
12. **Avoid:** Single-road dead ends over 2 km. Traffic jams in the core hurt chases in VI.

## Sources

- [GTA Today, GTA 2](https://gtatoday.com/maps/gta-2)
- [gtamap.io, GTA 2](https://gtamap.io/gta-2-map/)
- [gtamap.io, GTA 6 Vice City](https://gtamap.io/gta-6-map/vice-city/)
- [Grand Theft Wiki, Liberty City](https://www.grandtheftwiki.com/Liberty_City_in_GTA_1)
- [Grand Theft Wiki, San Andreas](https://www.grandtheftwiki.com/San_Andreas_in_GTA_1)
- [Grand Theft Wiki, Vice City](https://www.grandtheftwiki.com/Vice_City_in_GTA_1)
- [WikiGTA, Anywhere USA](https://en.wikigta.org/wiki/Anywhere,_USA)
- [Wikipedia, GTA VI](https://en.wikipedia.org/wiki/Grand_Theft_Auto_VI)
- [Wikipedia, GTA 2](https://en.wikipedia.org/wiki/Grand_Theft_Auto_2)
- [Mapheist, GTA 6 size](https://mapheist.com/en/analysis/gta-6-map-size/)
- [gtasixmap.com, regions](https://www.gtasixmap.com/guides/gta-6-map-regions)
- [SVG review](https://www.svg.com/2320008/gta-6-review/)
- [Wccftech review](https://wccftech.com/review/grand-theft-auto-vi-review-ps5pro/)

**Could not confirm:** actual street widths, block sizes, stunt jumps, or ramps and rooftop roads in GTA 2. Also not found: elevation in GTA VI (which has no official figures) and any Rockstar region page with detail. Fandom returned nothing useful.
