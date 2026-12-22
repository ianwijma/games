# Urbanism rules for a map generator

(Full researcher report, verbatim. Agent: architect -> researcher: urbanism patterns for a city generator.)

Tags: **V** = read in a source this session. **I** = my own inference or background knowledge, not checked. I found no source for building heights, street-pattern eras, park placement or island-city specifics. Those rows are all **I**.

## 1. Classic models and which fits a harbour city

| Model                                  | Rule                                                                                                                                                   | Fits harbour/island?                        |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| Burgess 1925 (concentric)              | Rings around the CBD, with growth by invasion and succession. It assumes a flat, featureless plain. (V)                                                | Only as a half-ring, because water cuts it. |
| Hoyt 1939 (sector)                     | Wedges along transport corridors. A sector keeps its character as it grows outward. (V)                                                                | Good for rail, river and road spokes.       |
| Harris & Ullman 1945 (multiple nuclei) | Several nuclei (port, university, industrial park, airport), each with its own gradient. They give nine zones. It has no rule for where nuclei go. (V) | **Best fit.** The port is a nucleus.        |

All three can be found in any large city (V). Port-specific models are McGee 1967 (port zone plus colonial core) and Vance's mercantile model (I).

**Generator recipe (I):**

1. Put the CBD at the old harbour, on the sheltered side of the coast.
2. Run Hoyt sectors along rail and arterials.
3. Add 2–5 secondary nuclei as absorbed towns, an airport and an industrial park.
4. Use rings only for the density and height gradient.

Shape rules for island and harbour cities (I):

| Feature                       | Rule                                                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Port                          | In the lee of the prevailing wind and swell, on deep, sheltered water. Usually a river mouth or a bay.                               |
| CBD                           | Within ~0.5–1.5 km of the original harbour.                                                                                          |
| Heavy industry and rail yards | Flat land beside the port. Wind blows from industry away from housing, so industry sits downwind.                                    |
| Waterfront redevelopment      | Old docks near the CBD become mixed use, offices and housing. The working port moves outward.                                        |
| Crossings                     | Bridges at the narrowest crossing, on the CBD axis. Ferries link places a bridge would not pay for. A bridge head becomes a nucleus. |
| Hills                         | The wealthy build on high ground, upwind and with views.                                                                             |
| Low ground                    | Industry and cheap housing.                                                                                                          |

## 2. Land-use shares

All rows are percent of developed land.

| Use                     | Range                        | Source                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Residential             | 30–40 (to 52 in small towns) | [Eisner et al., via arXiv 2510.15877](https://arxiv.org/pdf/2510.15877): 40; [Georgetown SC](https://cms7files.revize.com/georgetownsc/Document%20Center/Government/Department/Planning%20and%20Community%20Development/Downloads/Land-Use-Element-FINAL.pdf?t=202108240936030&t=202108240936030): ~30; [Center TX](https://www.centertexas.org/sites/default/files/center-land-use.pdf): 39 (V) |
| Roads and rights-of-way | 20–33                        | Eisner: 25; Georgetown: 26.7; [Pearsall TX](https://cms2.revize.com/revize/cityofpearsall/Documents/Departments/Planning%20and%20Community%20Development/Master%20Plan%20Chapter%204%20Land%20Use%20Study.pdf): 26.4 (V)                                                                                                                                                                         |
| Industry                | 5–10                         | Eisner: 10; Georgetown: 9.6; Center: 6; [APA PAS 14](https://www.planning.org/pas/reports/report14/): ~6.5 (V)                                                                                                                                                                                                                                                                                   |
| Parks                   | 5–8                          | APA PAS 14: 7.2 average. It rises with size: 5.1 below 50k people, 8.1 above 150k (V)                                                                                                                                                                                                                                                                                                            |
| Commercial              | 4–5                          | Eisner: 5 (V)                                                                                                                                                                                                                                                                                                                                                                                    |

A suggested split for a dense island city (I): residential 35, roads 25, commercial 7, industry 8 (port included), parks 8, civic and institutional 7, rest (water-edge, vacant) 10.

## 3. Street pattern by era and position (all I)

| Era                       | Pattern                                                               | Where it sits                                              |
| ------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------- |
| Medieval/pre-1800         | Organic, irregular, narrow (3–8 m), radial to the old gate or harbour | The core around the original harbour                       |
| Colonial/planned grid     | Orthogonal, uniform blocks                                            | Planned extensions, or the whole city if founded as a grid |
| Victorian (1840–1910)     | Regular grid or rows, rail-driven, terraces                           | Inner ring beside rail lines, the zone in transition       |
| Garden suburb (1900–1940) | Curvilinear, parkways, crescents, a village green                     | Middle ring, on the rail or tram edge                      |
| Postwar (1945–)           | Cul-de-sacs, loops, hierarchical, arterial-fed                        | Outer ring                                                 |
| Modern (1960–)            | Freeways, ring roads, interchanges                                    | Edge of the old city, cutting through the transition zone  |

## 4. Block sizes and street widths

Blocks, in metres:

| Place              | Size                                                    | Source                                                                   |
| ------------------ | ------------------------------------------------------- | ------------------------------------------------------------------------ |
| Portland downtown  | 61 × 61, street 20 m                                    | [Wikipedia](https://en.wikipedia.org/wiki/Downtown_Portland,_Oregon) (V) |
| Barcelona Eixample | ~113 × 113, street 20 m, chamfered corners, 133 m pitch | [arch2o](https://www.arch2o.com/city-block-size/) (V)                    |
| Manhattan          | ~80 × 274                                               | [Wikipedia, City block](https://en.wikipedia.org/wiki/City_block) (V)    |
| Chicago            | 100 × 200                                               | arch2o (V)                                                               |
| Seattle            | 73 × 98                                                 | arch2o (V)                                                               |
| Salt Lake City     | ~200                                                    | arch2o (V)                                                               |
| Walkable rule      | Sides of ~60–120 m. Over 200 m hinders walking.         | arch2o (V)                                                               |

Generator values (I, interpolated from the above): downtown 60–120 m; inner residential 80–150 × 150–250 m; suburban 120–250 × 200–400 m; industrial 200–500 m or more.

Right-of-way and spacing (US local standards; no NACTO or AASHTO text was found):

| Class          | ROW                  | Intersection spacing                      | Source                                                                                                                                                                                                                                    |
| -------------- | -------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local          | 15–18 m (45–60 ft)   | ≥ 40 m (125 ft)                           | [Lane Co.](https://cdnsm5-hosted.civiclive.com/UserFiles/Servers/Server_3585797/File/Government/County%20Departments/County%20Counsel/Lane%20Code/LC15.pdf), [Knoxville](https://archive.knoxplanning.org/zoning/Major_Road_Plan.pdf) (V) |
| Collector      | 18–26 m (60–84 ft)   | ≥ 90 m (300 ft), typically 400 m (¼ mile) | Knoxville, [Napa](https://www.cityofnapa.org/DocumentCenter/View/844/Part-3---Street-Standards) (V)                                                                                                                                       |
| Minor arterial | 24–30 m (80–100 ft)  | ≥ 120 m (400 ft), typically 0.4–0.8 km    | Knoxville, [Siloam Springs](https://siloamsprings.gov/DocumentCenter/View/425/2024-Master-Street-Plan?bidId=): 1 mile (V)                                                                                                                 |
| Major arterial | 30–40 m (100–136 ft) | ½ mile or more (≥ 800 m)                  | Knoxville, Napa, Lane (V)                                                                                                                                                                                                                 |
| Freeway        | 50–100 m (I)         | Interchanges 2–5 km urban (I)             |                                                                                                                                                                                                                                           |

## 5. Transit

Spacing:

| Mode                  | Spacing                                                    | Source                                                                                                                                                                           |
| --------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bus, US mean          | ~313–350 m. Guideline 150–365 m.                           | [Northeastern](https://repository.library.northeastern.edu/files/neu:822/fulltext.pdf), [ScienceDirect](https://www.sciencedirect.com/science/article/pii/S1077291X24000031) (V) |
| Bus, Europe (HiTrans) | 600 m, or 400 m in centres                                 | [Human Transit](https://humantransit.org/2010/11/san-francisco-a-rational-stop-spacing-plan.html) (V)                                                                            |
| Metro, Munich         | 700–900 m inside the city. This comes from a blog comment. | Human Transit (V, weak)                                                                                                                                                          |
| Metro, LA policy      | At most 2.4 km average                                     | [LA Metro](http://media.metro.net/projects_studies/nextgen/images/nextgen-report-tsp-final.pdf) (V)                                                                              |

Generator values (I):

- Metro or tram: 400–800 m in the core and 1–2.5 km outside.
- Commuter rail: 2–5 km.
- Tram and bus: 300–500 m.

Layout rules (I):

- Radial lines converge on the CBD, with one or two cross-links or a loop.
- Underground in the CBD and inner ring, then elevated or at grade outside, because tunnelling costs more per km.
- Stations sit at nuclei and at intersections with arterials.
- Rail corridors pull in industry and Victorian terraces.
- Harbour cities need tunnels or bridges to cross water.

## 6. Density and height gradients

- **Density gradient (V):** Clark's law says density falls as a negative exponential, D(x) = a·e^(−bx). The gradient b shrinks as cities grow larger and older. Newling's variant has a "density crater" at the very centre. A single exponential over-fits when a city has several centres. Source: [Angel, Lincoln Institute](https://www.lincolninst.edu/app/uploads/2024/04/1834_1085_angel_final_1.pdf).
- **Numbers (I, a rough rule):** b is about 0.1–0.3 per km in compact cities and 0.05–0.1 in sprawling ones. Density halves every ~3–7 km.
- **Peak density in the generator:**
  - Core: 10,000–30,000 people per km².
  - Inner ring: 6,000–15,000.
  - Suburbs: 1,000–4,000.

| Zone (I)          | Height                        | Plot coverage |
| ----------------- | ----------------------------- | ------------- |
| CBD core          | 15–60 storeys (50–200+ m)     | 70–100%       |
| CBD edge          | 8–20 storeys                  | 60–80%        |
| Transition zone   | 4–8 storeys                   | 50–70%        |
| Inner residential | 3–6 storeys                   | 40–60%        |
| Suburb            | 1–2 storeys                   | 20–35%        |
| Industrial        | 1–3 storeys, large footprints | 40–60%        |

Add height spikes at secondary nuclei and metro stations, around 50% of the CBD height.

## 7. Parks

All I, no sources found. Park share rises with city size (V, from APA PAS 14, see section 2).

| Type                   | Size and position                                      | Share of land |
| ---------------------- | ------------------------------------------------------ | ------------- |
| One large central park | 1–3% of city area, 1–3 km from the CBD                 | 1–3%          |
| Linear parks           | Along rivers, coasts and old rail lines, 30–150 m wide | 1–2%          |
| Neighbourhood parks    | 1–5 ha, one within 400 m of each home                  | 2–3%          |
| Small squares          | 0.1–1 ha, every 3–5 blocks and at transit stops        | ~0.5%         |
| Sports fields          | At the edge                                            | ~1%           |

## Gaps

- I found no real source for street-pattern eras, building heights, park shares or harbour siting. Sections 1 and 3 are standard textbook material from memory.
- I found no NACTO or AASHTO text and no metro spacing figures beyond Munich and LA.
- The Munich spacing is a blog comment, not a primary source.
- Most land-use figures come from small US towns, which skews them toward more suburban land than a dense island city would have.
- The Quora and flashcard results were excluded as unreliable.

Sources: all the links given inline above. I created no files.
