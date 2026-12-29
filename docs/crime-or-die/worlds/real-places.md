# Worlds from real places

Track 2 of [worlds](README.md). Search a place, put a frame around it, and it becomes a map. The data comes from
OpenStreetMap, a map of the whole world that everybody may use. No key is needed.

**In short:** it works for a neighbourhood, a city and a whole island, on every continent we tried. For players it needs either
ready-made maps or a server of our own: the free servers are often full. And like every sketch, you cannot play on it yet. See
[what is missing](custom-worlds.md#what-is-missing-before-you-can-play-on-a-drawn-map).

**Easy page:** [Worlds from real places](https://artifact.wijma.cloud/page/gk6gd3ck) (private). The same story in big letters,
with a button that reads aloud. Only there: seven live places to turn and drive on, and sliders for scale, neighbourhood and
nature. Its source is [pages/real.html](pages/real.html).

| You frame this                                               | You get this: 4,847 buildings                                    |
| ------------------------------------------------------------ | ---------------------------------------------------------------- |
| ![A frame over the centre of Amsterdam](pages/img/pick.webp) | ![The centre of Amsterdam as a game map](pages/img/ams-all.webp) |

## What we made with it

| Kind          | Places                                                                               |
| ------------- | ------------------------------------------------------------------------------------ |
| Cities        | Amsterdam, Paris, New York, Tokyo, Himeji, Marrakech, Rio de Janeiro                 |
| Special spots | Giza, Miyajima, Niagara Falls, Iguazú Falls, Stelvio Pass, Uluru                     |
| Shrunk        | Mount Everest (30 km), Hawaii (150 km), Bali (130 km), the south of Iceland (120 km) |

| Paris                                    | New York                                     | Tokyo                                       |
| ---------------------------------------- | -------------------------------------------- | ------------------------------------------- |
| ![Paris](pages/img/place-paris.webp)     | ![New York](pages/img/place-newyork.webp)    | ![Tokyo](pages/img/place-tokyo.webp)        |
| **Himeji**                               | **Marrakech**                                | **Rio de Janeiro**                          |
| ![Himeji](pages/img/place-himeji.webp)   | ![Marrakech](pages/img/place-marrakech.webp) | ![Rio de Janeiro](pages/img/place-rio.webp) |
| **Niagara Falls**                        | **Hawaii, 150 km shrunk to 9.5**             | **Bali, 130 km shrunk to 9**                |
| ![Niagara](pages/img/place-niagara.webp) | ![Hawaii](pages/img/place-hawaii.webp)       | ![Bali](pages/img/place-bali.webp)          |

All 17 are on the page [Map making findings](https://artifact.wijma.cloud/page/hopi6wso).

## How it works

| Step         | What happens                                                                                       |
| ------------ | -------------------------------------------------------------------------------------------------- |
| 1. Ask       | An Overpass server gets one question for the frame: roads, water, green, land use, rivers, tunnels |
| 2. Glue      | Streets and coasts come cut up at every crossing. They are joined again                            |
| 3. Translate | A motorway becomes a highway, a residential road a street. Land use becomes a zone                 |
| 4. Guess     | The kind of neighbourhood follows from the real buildings, per square of 50 m                      |
| 5. Heights   | Pictures with a number hidden in the colour. The browser must not "improve" those colours          |
| 6. Climate   | Temperature and rain of a whole year decide what grows on empty land                               |
| 7. Hand over | A sketch, the same file as a drawing. You can change it by hand afterwards                         |

### Which neighbourhood is it?

The map data hardly ever says. So we look at what stands in the square, together with the squares around it.

| What stands there                           | Becomes                                         |
| ------------------------------------------- | ----------------------------------------------- |
| Small houses wall to wall, over 36% covered | Old town, or row houses when they are low       |
| Bigger buildings, over 34% covered          | City blocks                                     |
| 4 floors or more, with space between        | Apartment blocks                                |
| 11 floors or more, or offices from 6 floors | Downtown                                        |
| Loose houses                                | Suburbs. Big ones with much land: the rich side |
| Mostly warehouses, or schools               | Industry, or a campus                           |
| Under 2.5% covered                          | Nature                                          |

A zone you draw always wins.

| Old town                                  | City blocks                                     | Apartment blocks                                    |
| ----------------------------------------- | ----------------------------------------------- | --------------------------------------------------- |
| ![Old town](pages/img/zone-old-town.webp) | ![City blocks](pages/img/zone-city-blocks.webp) | ![Apartment blocks](pages/img/zone-apartments.webp) |
| **Downtown**                              | **Suburbs**                                     | **Rich side**                                       |
| ![Downtown](pages/img/zone-downtown.webp) | ![Suburbs](pages/img/zone-suburbs.webp)         | ![Rich side](pages/img/zone-rich-side.webp)         |

### What grows on empty land?

The climate decides. The whole table is in [shared.md](shared.md#what-grows-where). Rounded examples, with the temperature at sea
level:

| Place            | A year on average | Rain     | Height  | Becomes      |
| ---------------- | ----------------- | -------- | ------- | ------------ |
| Hawaii, wet side | 23°               | 2,000 mm | 0 m     | Jungle       |
| Hawaii, dry side | 24°               | 130 mm   | 0 m     | Sand desert  |
| Hawaii, the top  | 24°, a volcano    | 500 mm   | 4,000 m | Lava field   |
| Amsterdam        | 10°               | 850 mm   | 0 m     | Grassland    |
| Mount Everest    | 24°               | 400 mm   | 8,000 m | Snow and ice |

| Jungle                                | Sand desert                                | Lava field                              |
| ------------------------------------- | ------------------------------------------ | --------------------------------------- |
| ![Jungle](pages/img/zone-jungle.webp) | ![Sand desert](pages/img/zone-desert.webp) | ![Lava field](pages/img/zone-lava.webp) |

## Area and scale

You choose the area and the scale. The page shows how big the map becomes.

| Area          | Scale by itself                                      | What you get                         |
| ------------- | ---------------------------------------------------- | ------------------------------------ |
| Up to 6.5 km  | 1.3 times life size, a bit less from about 5.5 km on | Every street, real neighbourhoods    |
| 6.5 to 250 km | Shrinks. Hawaii: 150 km becomes 9.5 km               | Main roads, towns, nature, mountains |
| Up to 12 km   | You can also set **1 : 1**, exactly life size        | From 6.5 km on, only the main roads  |

- The rule: `min(1.3, (7 + km / 60) / km)`.
- Game roads are wider than real ones. That is why a neighbourhood is made a bit bigger. At 1 : 1 the centre of Amsterdam got
  2,777 buildings, against 4,847 at 1.3 : 1.
- On a shrunk island every city gets a downtown, and every town a size you can drive round in. When towns would overlap, the
  biggest one stays. Mountains are made twice as high, or you hardly see them.

| Amsterdam, 1.3 times life size: 4,847 buildings                     | Life size: 2,777 buildings                          |
| ------------------------------------------------------------------- | --------------------------------------------------- |
| ![Amsterdam at 1.3 times life size](pages/img/place-amsterdam.webp) | ![Amsterdam at life size](pages/img/scale-1-1.webp) |

## Measured

On the development machine, with other work next to it. Nothing on a phone.

| Place                 | Buildings | Download | Making the city |
| --------------------- | --------- | -------- | --------------- |
| Amsterdam, 2.4 km     | 4,847     | 9 MB     | 1.5 to 2.9 s    |
| Barcelona, 2.4 km     | 5,695     | -        | 1.9 s           |
| Manhattan, 2.4 km     | 1,417     | -        | 2.7 s           |
| Iguazú, 3.4 km        | -         | 0.8 MB   | 1.0 s           |
| Hawaii, 150 km        | -         | 10 MB    | 1.8 s           |
| South Iceland, 120 km | -         | 35 MB    | 3.6 s           |

Downloads are before compression. A sketch of such a place is 120 to 750 KB.

## What we learned

- **Of buildings, only ask the size and the kind.** The outlines are most of the data by far.
- **Grass is not a park.** The first version made a park of everything green. The owner saw at once that it was wrong.
- **There is no "sea" in the data.** Only a coast line, with water on its right. You close it along the frame yourself.
- **Canals stop at a bridge** and go on behind it. Follow the middle line of the canal to know where the bridge is.
- **Real mountain roads have their hairpins already.** Adding ours made a knot of the Stelvio Pass. Only a shrunk island gets
  them.
- **Heights wobble next to quays and towers.** That gave waterfalls in the Seine. Wide water now only falls within 650 m of a
  waterfall that is on the map.
- **Landmarks are in the heights as well.** A pyramid stood on a hill in the shape of itself, until we took the height
  around it.
- **A full server sometimes answers "fine"** with an error page, or with half the data. Check the answer itself.
- **Two numbers per place are enough for nature.** They got Hawaii, Uluru and Everest right. One weather point per island is
  not enough: we ask 16 for a big area, and 25 was over the limit of the free service.
- **Tiny islets crashed the map maker** (Bali, Iceland). There is a test for it now.

## Where the data comes from

| What            | Service             | Their rule                                                                   |
| --------------- | ------------------- | ---------------------------------------------------------------------------- |
| Search          | Nominatim           | One question a second for the whole app, never while typing                  |
| Map to pick on  | OpenStreetMap tiles | Only what someone looks at, no downloading ahead                             |
| Streets, houses | Overpass, 2 servers | The main one strongly discourages apps. Private.coffee allows any project    |
| Heights         | Terrain Tiles (AWS) | Open data. Name the sources                                                  |
| Weather         | Open-Meteo          | Free without ads or income, 600 questions a minute. A big area counts as 416 |

Good enough to try things by hand, and not for players. The main Overpass server refused two of the first four questions.

### Three ways to give it to players

| Way                                          | Good                                 | Bad                                                            |
| -------------------------------------------- | ------------------------------------ | -------------------------------------------------------------- |
| **Ready-made maps** in the game              | No server, always works              | Nobody chooses their own place                                 |
| **One world file** (Protomaps, about 120 GB) | Any place, from a simple file server | Not tried. Less detail about buildings, shapes cut up in tiles |
| **Our own Overpass** for some countries      | Nothing to rewrite                   | Heavy: Britain and Ireland alone take 160 GB of disk           |

An Overpass server for the whole world is far too heavy: the public ones have 128 to 256 GB of memory. The owner decided: the
free servers for now, hosting later. Our advice is ready-made maps first, because they need nothing.

### Licences

Our reading, not legal advice.

- "© OpenStreetMap contributors" has to be visible in the game: a start screen, the menu or the credits.
- A sketch made from their data is most likely a "derivative database" (ODbL). Whoever gets the game may ask for that file.
  The code, the art and the game stay ours.
- The heights come from many countries. A game that ships such a map needs their whole list of credits.
- The free service of Open-Meteo is not for a game that earns money. A saved sketch does not need it any more.

## Known gaps

- Houses follow the kind of neighbourhood, not the real outline or height. You know the streets, not the building.
- Railway yards are there, the lines between them are not.
- On land a map stops at a black edge ([shared.md](shared.md#the-edge-of-a-map)). In Amsterdam it cuts canals and houses.
- A part that no road reaches stays on the map. The page only warns.
- The height grid has a point every 12 to 30 m. Smaller cliffs and walls are gone.

![Amsterdam is cut off at a straight edge](pages/img/edge-amsterdam.webp)

_On land the map is cut straight off. Our advice is fog (task R2)._

## Tasks

| #   | Task                       | Size | Needs | Done when                                                                                          |
| --- | -------------------------- | ---- | ----- | -------------------------------------------------------------------------------------------------- |
| C0  | PR 53 up to date           | L    | -     | Shared with the other track: [the steps](shared.md#bring-pr-53-up-to-date)                         |
| C1  | A network from the drawing | L    | C0    | Shared too: [the notes](custom-worlds.md#notes-for-whoever-starts). Without it there is no traffic |
| R1  | Ready-made cities          | M    | C2    | Three real places as level files in the game, with their credits on a screen                       |
| R2  | A softer edge              | M    | C0    | Fog, so you never see the straight cut. Question 266                                               |
| R3  | Landmark buildings         | M    | C0    | The biggest real buildings of a place keep their own outline and height                            |
| R4  | Railways                   | M    | C1    | Real lines between the stations, with the trains the game has now                                  |
| R5  | Try the world file         | M    | -     | One city cut out of the file (`pmtiles extract`), next to the same city from Overpass              |
| R6  | A second reader            | L    | R5    | Tiles in, the same sketch out, and the tests of `osm.ts` pass on three cities                      |
| R7  | Host it                    | M    | R6    | The page works with only the addresses in `sources.ts` changed. The server is a homelab thread     |
| R8  | Players pick a place       | L    | R7 C2 | Search, frame and play from the lobby, on a phone                                                  |

- **R5 can start now.** It needs nothing of the other tasks, and it decides whether R6 to R8 make sense.
- When R5 looks bad, the second choice is an own Overpass server for a few countries.
- Search can stay with Nominatim: a few questions a day fit its rules.

## Files on the branch

| File                      | What                                                   |
| ------------------------- | ------------------------------------------------------ |
| `src/sketch/osm.ts`       | The question to the server, and its answer as a sketch |
| `src/sketch/guess.ts`     | Tells old town from suburb by the real buildings       |
| `src/sketch/world.ts`     | What grows where, from the climate                     |
| `src/sketcher/Pick.tsx`   | Search, frame, area and scale                          |
| `src/sketcher/earth.ts`   | Fetches heights and climate                            |
| `src/sketcher/sources.ts` | The addresses of all services, in one place            |

Command line: `npm run map -w @games/crime-or-die -- real 52.3702,4.8952 --km 2.4 --name Amsterdam`. Add `--mountains 2`,
`--stretch 1` or `--weather rain`. It keeps the data in `~/.cache/crime-map/osm`, so a second run asks nobody.
