# GTA IV and V map study: findings and generator patterns

(Full researcher report, verbatim. Agent: architect -> researcher: HD-era deep map study.)

**Limits first**

- I did not view any map images and did not measure from pixels. Downloading images would have meant creating files through the shell, which your rules forbid. The sizes below come from fan area figures. Every distance or block size I give is I or G.
- Rockstar has never published an official area for either map.
- I got no usable data on street widths, block sizes, ramp spacing, parks or building height. Those are G or I.
- gta.fandom.com returned 402 for the Interstate 2 and Plumbers Skyway pages. The Grand Theft Wiki pages for Alderney's roads, the V metro and the V river channel were thin or 404.

## GTA IV: Liberty City

**Whole map**

- Total area is about 16 km² (16.14 including water). Land is about 3 sq mi, or 8.4 km² by a second fan measure. V (fan figures).
- A 2008 poster derived 3.0 sq mi of land and 6 sq mi for the bounding box. The scale was 967 px per mile on IGN's map scan. V.
- That puts the bounding box at roughly 4 × 4 km. I.
- It is entirely islands, with no mainland. V.
- There are 65 districts by Grand Theft Wiki and 56 by the Fandom wiki. V.
- The layout copies New York. V. The scale is compressed, so landmarks sit closer together than in the real city. V.
- There are no routes out of the city. V.

**Layout and links**

- Broker and Dukes share a big southeastern island. Bohan is a small northeastern island. Algonquin is the central island. Alderney sits to the west, across the river. V.
- Small islands: Charge (industrial, under the East Borough Bridge), Colony (cemetery, lighthouse, hospital, linked by Leaper's Bridge) and Happiness (statue, no road link). V.
- Every island except Happiness is linked to Algonquin by bridge or tunnel. V.

| Link                     | Between                            | Real-world model          |
| ------------------------ | ---------------------------------- | ------------------------- |
| Broker Bridge            | Broker and Algonquin               | Brooklyn Bridge           |
| Algonquin Bridge         | Algonquin and Broker               | Manhattan Bridge          |
| East Borough Bridge      | Algonquin, Dukes, Bohan and Charge | Triborough Bridge         |
| Dukes Bay Bridge         | Dukes and Bohan                    | Throgs Neck Bridge        |
| Northwood Heights Bridge | Bohan and Algonquin                | Alexander Hamilton Bridge |
| Hickey Bridge            | Algonquin and Alderney             | George Washington Bridge  |
| Tudor Bridge             | Tudor and Acter Industrial Park    | Wittpenn Bridge           |
| Booth Tunnel             | Algonquin and Alderney             | Lincoln Tunnel            |

- All entries are V. The bridge table is from Grand Theft Wiki. The Booth Tunnel is from two pages.
- **Dukes–Bohan gap filled:** two crossings exist. The Dukes Bay Bridge is the direct one. The East Borough Bridge is a multi-way crossing that also touches Algonquin and Charge. V.
- The bridges are closed at the start. Crossing one gives an instant six-star wanted level. Algonquin unlocks after "Blow Your Cover". Everything, Alderney included, unlocks after "Three Leaf Clover". V.
- Two bridges join Broker to Algonquin, so a second crossing is always one island-length away. V.

**Highways (V for names, G for geometry)**

- Each borough has one main freeway:
  - Algonquin–Dukes Expressway: Midtown Algonquin to Francis Airport, along the Broker/Dukes boundary. About 1.9 mi.
  - Broker–Dukes Expressway: Downtown Algonquin to northern Dukes, along the east and north shore of the shared island.
  - Northern Expressway: northern and eastern Bohan. Modelled on the Cross-Bronx Expressway.
  - Plumbers Skyway (Alderney): an orbital road around Alderney, from Leftwood in the north to Normandy in the south. About 2 to 3 mi.
  - Union Drive East and West: run along Algonquin's east and west rivers.
- **Alderney highways gap:** I found only the Plumbers Skyway, described as an orbital road. No ramp, interchange or lane data. Bohan's highway is likewise only "elevated" in fan descriptions. Unfilled.
- **Elevated sections:** Bohan mirrors the Bronx with elevated highways. V.

**Per borough**

| Part      | Notes                                                                                                                                                                                                                              |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Algonquin | Dense skyscraper core. Middle Park (alien-shaped lake) is the big green space. Star Junction (Times Square), Rotterdam Tower and the Civilization Committee building sit in the middle. Streets are named after state capitals. V. |
| Broker    | Brownstones, projects, a Coney Island boardwalk (Firefly Island). Downtown Broker, Outlook Park, BOABO under the bridges. East districts are rougher. V.                                                                           |
| Dukes     | Mostly residential. Francis International Airport at the eastern end of the Algonquin–Dukes Expressway. Stadium in Meadow Hills area. V.                                                                                           |
| Bohan     | Smallest island. Run-down projects. Few jumps. V.                                                                                                                                                                                  |
| Alderney  | Industrial and suburban. Container port (Port Tudor), a nuclear plant in Acter, a prison. V.                                                                                                                                       |

- Bohan is the smallest island, described as "practically upstate". V.
- **Airport:** Francis International sits in Dukes. You cannot fly its aircraft. V. Runway count not found.
- **Subway:** two routes. The inner route runs Algonquin to Bohan. The outer route runs Algonquin, Broker and Dukes. V.
- **Stunt jumps:** 50 in total. A single source (GTA Intel, unconfirmed) gives Alderney 18, Algonquin 15, Dukes 10, Bohan 4 and Broker 3. V for the total, I for the split.
- **Density gradient:** high-rise Algonquin, then mid-rise Broker, then low-rise Dukes, then industrial Alderney. I.

**Reception**

- Praised: density and atmosphere. Forum posters call it "so alive, so dense" next to V. V.
- Criticised: traffic on console was too light for a city modelled on New York. Star Junction has too few pedestrians. Some say the city is lifeless despite the crowds, and vehicle variety is low. V.

## GTA V: Los Santos and Blaine County

**Size**

- Total is 29.28 sq mi (75.84 km²). Land is 48.15 km² (18.59 sq mi). Water is 27.69 km². V (fan).
- Wikipedia's "49 sq mi" figure is widely repeated but conflicts with the above. I trust 75.84 km² more. V.
- **Rural vs urban gap filled:**
  - Los Santos city is 5.74 sq mi of land, about 31% of the land. V (fan). The 20% figure, which counts the whole map including water, is my calculation.
  - Los Santos County, with the city, is 11.19 sq mi, about 60% of the land. Blaine County without the Alamo Sea is 7.4 sq mi, about 40%.
  - The rural share of land is roughly 70% if you exclude the city, and about 40% if you count only Blaine County.
- The map is one island. Ocean lies west, south and east. Blaine County is north of Route 68. V.

**Los Santos districts**

- Wikipedia lists 39 districts, each mapped to an LA counterpart. V.
- Ring order, west to east:
  - Pacific coast: Del Perro, Vespucci (canals), Pacific Bluffs.
  - Westside rich: Richman, Rockford Hills, Morningwood.
  - Centre: Downtown, Pillbox Hill, Legion Square, Little Seoul.
  - North: Vinewood, Vinewood Hills, Mirror Park.
  - South: Strawberry, Davis, Rancho, Chamberlain Hills.
  - East and southeast: East Los Santos, La Mesa, El Burro Heights.
  - Port and industry: Elysian Island, Terminal, Banning, Cypress Flats.
- V for names. I for the ring reading. Downtown sits in the middle of the city, closer to the south and east than to the coast. I.
- Maze Bank Tower is the tallest building. Legion Square, FIB and IAA sit around Downtown. The Vinewood sign and Galileo Observatory are on the northern hills. The pier is at Del Perro. V.
- The Vinewood Hills form a ridge along the north edge of the city, so the hills mark where city ends and county begins. I.

**Roads**

- Four Interstates: I-1 Los Santos Freeway, I-2 Del Perro, I-4 Olympic, I-5 La Puerta. I-3 is absent. V.
- Rural and urban routes: Route 1 Great Ocean Highway, 11 Tongva Drive, 13 Senora, 15 Palomino, 20 Elysian Fields, 68. V.
- Interstates circle the metro area "before ending or merging into other roads". V.
- **Interchanges (V from Fandom and Grand Theft Wiki):**
  - **I-2 Del Perro:** west end at the Great Ocean Highway in Del Perro. East end at the I-4/Route 15 and Route 20 junction in East Los Santos. It crosses I-5 in Little Seoul. Downtown has four overpasses modelled on US 101 in LA. The East LS interchange resembles the East LA Interchange.
  - **I-4 Olympic:** starts at a semi-directional T off I-5's upper deck, so I-5 has at least two decks there. It is completely elevated, four lanes each way, with the Transit Arrow rail line and Strawberry Station in the median. East of Downtown it crosses Route 17 at a scissor-loop interchange. About 1,000 ft later it flies over a four-level interchange of Route 20 and I-2.
  - **I-5 La Puerta:** runs through southern Los Santos. Starts at a T off Del Perro, becomes the Miriam Turner Overpass through West Los Santos, and ends at the port as Elysian Fields Freeway. Junctions in Little Seoul with SA-22 (leading to SA-19 and the airport) and I-4.
- **Stacked and sunken gap:** only the above. The stack at I-5/I-4 and the four-level East LS interchange are the stacked parts. I found no source for sunken sections.
- Interchange spacing: I-4 to the four-level interchange is about 1,000 ft (300 m). I-5 to the airport exit is about 1,400 ft (430 m). V (source figures). Ramp spacing along the freeways is not found.
- Route 68 crosses the middle of the island. I-2's west end is on the Great Ocean Highway. I.
- Lanes: four each way on I-4. V. Others G.

**River and water**

- The Los Santos River channel is a concrete drain. The only source was a stunt-jump entry (La Puerta storm drain). Its route is not found. V for the drain, G for the rest.
- Canals: Vespucci Canals, modelled on the Venice Canals. V.
- Alamo Sea is a large inland lake modelled on the Salton Sea. Stab City is on its west shore, Sandy Shores on its south shore. V.
- Port of Los Santos and Elysian Island sit in the southeast. V.
- Mirror Park has a small lake. V.

**Airport**

- LSIA is based on LAX. Three runways: one north–south and two west–east. The west–east pair are 740 m each. The north–south one is 595 m. V. The page's runway labels are inconsistent.
- It sits in the south, reached from I-5 via Little Seoul, SA-22 and SA-19. V.
- Fort Zancudo (military) is in the west of Blaine County, and McKenzie Field is at Grapeseed. V.

**Rail and metro**

- Los Santos Transit Arrow line runs in the I-4 median with Strawberry Station. V. The Brown Streak Railroad exists but I found no V-era route. Station counts not found.

**Blaine County**

- Grand Senora Desert in the centre, with a wind farm, Palmer-Taylor power station and Bolingbroke prison. V.
- Sandy Shores is on the south shore of the Alamo Sea. Harmony is a few buildings on Route 68. Grapeseed is a farm town to the northeast. Paleto Bay is a small town on the north tip. V.
- Mount Chiliad, the highest point, has a tramway from Pala Springs. Summit is about 800 m in game coordinates. V.
- Other landmarks: Mount Gordo and the El Gordo Lighthouse in the east, Fort Zancudo and Mount Josiah in the west. V.
- Towns on the main road are about a county-length apart, so Route 68 and the Great Ocean Highway work as long chase roads. I.

**Stunt jumps**

- There are 50 jumps, and 25 are enough for 100% completion. V.
- Split by GTABase: 40 in Los Santos and 10 in Blaine. By CollectPin: Los Santos 38, Grand Senora 3, Mount Chiliad 2, Paleto 2, Sandy Shores 2, Vinewood Hills 2, Blaine 1. V.
- Clusters on Elysian Island, LSIA, La Puerta, Little Seoul and Pillbox Hill. V.

**Reception**

- Praised: Los Santos as "the finest realisation of a city in gaming" (PC Gamer), and the Eurogamer, GamesRadar+ and Game Informer reviews called the world vibrant. V.
- Criticised: Screen Rant found the content too spread out and preferred the smaller, denser San Andreas. V. Forum players say Los Santos feels empty or artificial. V.
- I found no critic quote that calls Blaine County empty. Fans mostly like it. V.

## Patterns a generator could encode

| #   | Pattern                     | Number                                                                                              | Mark |
| --- | --------------------------- | --------------------------------------------------------------------------------------------------- | ---- |
| 1   | Land share of the whole map | IV about 52% (8.4 of 16 km²). V about 63% (48 of 76 km²)                                            | V    |
| 2   | City share of land          | IV about 100%. V about 31%                                                                          | V    |
| 3   | Water around the city       | IV is all islands. V is ocean on three sides plus one lake                                          | V    |
| 4   | Downtown position           | IV: central island, linked to every other island. V: city centre, shifted south and east            | V/I  |
| 5   | Ring order                  | High-rise core, then mid-rise, then low-rise residential, then industrial or port at the water edge | I    |
| 6   | Hub island                  | One central island, with each outer island linked to it by at least one bridge or tunnel            | V    |
| 7   | Second crossing             | Broker has two bridges to the hub. Give each big island 2 links                                     | V    |
| 8   | Outer-to-outer link         | One bridge between two outer islands (Dukes Bay Bridge)                                             | V    |
| 9   | Locked start                | Bridges closed at the start, then unlocked in stages (2 stages in IV)                               | V    |
| 10  | Freeway per island          | 1 named freeway on each of 5 IV landmasses, 4 interstates plus about 6 routes in V                  | V    |
| 11  | Orbital road                | One orbital road around the industrial island                                                       | V    |
| 12  | Freeway along shore         | Broker–Dukes and Union Drive run along the water edge                                               | V    |
| 13  | Stack                       | 2 levels at the I-5/I-4 junction, 4 levels at the East LS interchange                               | V    |
| 14  | Interchange spacing         | 300 to 430 m between linked junctions                                                               | V    |
| 15  | Elevated freeway            | One fully elevated freeway with 4 lanes each way and a rail line in the median                      | V    |
| 16  | Block size                  | G: 80 to 120 m in dense districts, 150 to 250 m in suburbs                                          | G    |
| 17  | Lanes                       | G: 2 lanes for local, 4 for arterial, 6 to 8 for freeway                                            | G    |
| 18  | Airport                     | One airport on the edge, 2 to 3 runways of 600 to 750 m each, reached by two exits in a row         | V/I  |
| 19  | Rural zones                 | Mountain, lake, desert, one farm town, one coast town, military base, prison                        | V    |
| 20  | Stunt jumps                 | About 50. Place 60% to 80% in the city. Cluster them at the port, airport and freeway interchanges  | V    |
| 21  | Density                     | Give the dense core pedestrians and traffic. Both games were criticised when the core was too quiet | V    |
| 22  | Chase loops                 | A ring of freeway plus two crossings of a river or channel gives a loop of at least 3 crossings     | I    |

## Not verified

- Block size and street widths.
- Ramp spacing along freeways.
- Parks and building height.
- Alderney highway geometry.
- Sunken freeways.
- V metro stations and the V river channel route.
- Francis airport runways.

## Sources

- [Wikipedia: Liberty City](https://en.wikipedia.org/wiki/Liberty_City_(Grand_Theft_Auto))
- [Wikipedia: Los Santos](https://en.wikipedia.org/wiki/Los_Santos_(Grand_Theft_Auto))
- [Grand Theft Wiki: Liberty City in GTA IV Era](https://www.grandtheftwiki.com/Liberty_City_in_GTA_IV_Era)
- [Grand Theft Wiki: Bridges in GTA IV](https://www.grandtheftwiki.com/Bridges_in_GTA_IV)
- [Grand Theft Wiki: Freeways in GTA IV](https://www.grandtheftwiki.com/Freeways_in_GTA_IV)
- [Grand Theft Wiki: Interstate System in GTA V](https://www.grandtheftwiki.com/Interstate_System_in_GTA_V)
- [Grand Theft Wiki: Interstate 5](https://www.grandtheftwiki.com/Interstate_5)
- [Grand Theft Wiki: LSIA in GTA V](https://www.grandtheftwiki.com/Los_Santos_International_Airport_in_GTA_V)
- [Grand Theft Wiki: Los Santos in GTA V](https://www.grandtheftwiki.com/Los_Santos_in_GTA_V)
- [ALLGTA: GTA 4 map](https://allgtaworld.com/guides/gta-4-map)
- [ALLGTA: GTA 5 map guide](https://allgtaworld.com/guides/gta-5-map-guide)
- [GTAForums: map comparison](https://gtaforums.com/topic/821812-the-most-accurate-gta-map-comparison-ever/)
- [GameFAQs: size of Liberty City](https://gamefaqs.gamespot.com/boards/933037-grand-theft-auto-iv/44843458)
- [GTA Highways and More: Olympic Freeway](https://gta-highways-and-more.fandom.com/wiki/Olympic_Freeway)
- [GTA Highways and More: La Puerta Freeway](https://gta-highways-and-more.fandom.com/wiki/La_Puerta_Freeway)
- [GTA Highways and More: Freeways in GTA IV](https://gta-highways-and-more.fandom.com/wiki/Freeways_in_GTA_IV)
- [GTABase: GTA 5 stunt jumps](https://www.gtabase.com/grand-theft-auto-v/guides/gta-5-stunt-jumps-locations-all-50-stunt-jumps-map-guide)
- [Grand Theft Wiki: Stunt Jumps in GTA IV](https://www.grandtheftwiki.com/Stunt_Jumps_in_GTA_IV)
- [GTA Intel: GTA 4 stunt jumps by borough](https://gtaintel.com/news/gta-4-all-stunt-jumps-guide)
- [VicePulse: every GTA map compared](https://vicepulse.net/guides/every-gta-map-compared/)
- [GTAForums: Liberty City too empty?](https://gtaforums.com/topic/473288-dont-you-think-liberty-lc-city-is-too-empty/)
