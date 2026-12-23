# Crime or Die: maps from a drawing or a real place

Status: proof of concept (2026-12-23), next to the map generator and not part of
its page yet. Decided: rows 173 to 175 in [decisions.md](decisions.md). Still
open: question 136 in [open-questions.md](open-questions.md).

## Open it

- On your machine: `npm run dev`, then `http://localhost:3000/crime-or-die/draw/`.
- On a phone: `/crime-or-die/draw/` on the preview site of a pull request.
- Never part of a release, like the [map generator](map-generator.md).

## The idea: one sketch

```
your drawing ──┐
               ├─► sketch ─► blocks ─► the normal generator: lots, buildings, yards, street things
a real place ──┘
```

A **sketch** is a small file with roads, zones, water and beaches. A real place
fills one in, and after that you can change it by hand. The generator already
had the right seam: a city is a set of blocks with a zone, and whatever is not a
block is road. So a sketch only has to deliver blocks.

| Step          | Where                          | What it does                                               |
| ------------- | ------------------------------ | ---------------------------------------------------------- |
| Sketch        | `src/sketch/sketch.ts`         | The file format, and reading one from a file               |
| Real place    | `src/sketch/osm.ts`            | The question to the map server, and its answer as a sketch |
| Neighbourhood | `src/sketch/guess.ts`          | Tells old town from suburb by the real buildings           |
| Nature        | `src/sketch/world.ts`          | What grows where, from the weather of a whole year         |
| Land          | `src/sketch/land.ts`           | Heights, drawn hills and nature as one grid                |
| Heights       | `src/sketcher/earth.ts`        | Fetches real heights and weather                           |
| City          | `src/sketch/city.ts`           | Roads get their width, the rest becomes blocks             |
| Shapes        | `src/sketch/clip.ts`           | Adding and subtracting shapes in whole centimetres         |
| Page          | `src/sketcher`                 | Pick a place, draw, look                                   |
| Command line  | `npm run map … real`, `sketch` | Pictures and checks without the page                       |

`src/map` and `src/draw` know nothing about sketches, apart from: `Coast.edge`
(a map with a hard edge), the roadblock, the extra zones, and `City.terrain`.

## The edge of the map

| Kind of map      | Behind the edge | Roads over the edge               |
| ---------------- | --------------- | --------------------------------- |
| On land          | Nothing, black  | A row of barriers across each one |
| Drawn in the sea | The sea         | Stop at the coast                 |
| A whole island   | The sea         | Stop at the coast                 |

## Extra zones

The generator's islands have 9 zones. The rest of the world needed 29 more. They
come after the old ones in the list, so every existing map stays exactly the same.

| Homes                  | Work and shops        | Land in use | Nature                                 |
| ---------------------- | --------------------- | ----------- | -------------------------------------- |
| Old town, city blocks  | Schools and hospitals | Cemetery    | Grassland, woodland, wetland, mangrove |
| Row houses, apartments | Shopping centre       | Square      | Jungle, savanna, bushland, pine forest |
| Desert town (medina)   | Railway               | Rice fields | Sand desert, red desert, salt flat     |
| Shanty town, village   |                       | Plantation  | Tundra, snow and ice, rock, lava field |

### Nature comes through

- Land without a drawn zone and without houses becomes nature. In "Map…" you
  choose what empty land is on a drawn map: a town, or any kind of nature.
- On a real place the climate decides: the temperature and the rain of a whole
  year, colder the higher you go. So one side of Hawaii is jungle, the other dry.
- Where the ground is red (Australia, the Kalahari, the American southwest) the
  sand and the rocks are red. Near a volcano bare ground is lava.
- Nature has no pavement and no straight borders: one kind runs over into the next.
  Steep slopes show bare rock. Rice fields follow the height lines.

## Height

- A grid over the whole map, at most 385 points wide. The game can ask it:
  `heightAt(city.terrain, x, y)`.
- The camera hangs above the land under it, so a mountain rises towards you when
  you come close. Every shader reads the same grid.
- "Mountains" makes them flat, or up to 4 times as high. A whole island gets 2×.
- Draw your own with **Hill**: a hill, a mountain, or a volcano with a crater.

## Whole islands

From 6.5 km on, an area is a region: no separate houses, only the bigger roads,
and it shrinks. Hawaii's Big Island (150 km) becomes 9.5 km. Every town gets a
size you can drive round in, and a city gets a downtown.

Map data hardly ever says what kind of homes there are. So `guess.ts` looks at the
real buildings in every square of 50 m: how much ground they cover, how big and
how high they are, and what they are for. A zone you draw always wins.

## Measured

Areas of 2.4 by 2.4 km, enlarged 1.3 times. On the development machine.

| Place               | Buildings made | Time to make | Sketch |
| ------------------- | -------------- | ------------ | ------ |
| Amsterdam, centre   | 4,819          | 1.8 s        | 176 KB |
| Barcelona, Eixample | 5,695          | 1.9 s        | 117 KB |
| New York, Manhattan | 1,417          | 2.7 s        | 237 KB |

Regions take 1 to 4 s: Hawaii's Big Island about 2 s, the south of Iceland 3.6 s. How smoothly a phone draws the hills is not measured yet.

## Where the map data comes from

No API key is needed. Five free services are used now, each straight from the
browser:

| What            | Service              | Their rule                                                                   |
| --------------- | -------------------- | ---------------------------------------------------------------------------- |
| Search          | Nominatim            | 1 question a second for the whole app, never while typing                    |
| Picture to pick | OpenStreetMap tiles  | Only what someone looks at, no downloading ahead                             |
| Streets, houses | Overpass (2 servers) | The main server strongly discourages apps; Private.coffee allows any project |
| Heights         | Terrain Tiles (AWS)  | Open data; name the sources                                                  |
| Weather         | Open-Meteo           | Free without ads or income, 600 questions a minute; a region counts as 416   |

Fine for trying things out by hand, not for players: during this work the main
Overpass server refused two of the first four requests because it was full.

### Hosting it ourselves

| Option                                 | Size                                          | For                                                                 | Against                                                            |
| -------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **One world file (Protomaps PMTiles)** | about 120 GB                                  | Any place, a plain file server, also gives the picture to pick from | Not tried yet: less detail about buildings, shapes cut up in tiles |
| Own Overpass server, one country       | Britain and Ireland: 160 GB disk, 8 GB memory | Same data as now, nothing to rewrite                                | Not the whole world                                                |
| Own Overpass server, the world         | the public ones have 128 to 256 GB memory     | Everything                                                          | Far too heavy                                                      |
| A cache in front of the public server  | small                                         | Quick to make                                                       | New places still depend on them                                    |

Decided (row 173): the free servers stay for now, while only the owner uses this.
Hosting comes later.

### Plan for later: our own map data

Start when more people than the owner use the page, or when the free servers get
in the way. Proposed: the world file.

| Step       | What                                                                                                                  | Go on when                                                     |
| ---------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 1. Try     | Cut one city out of the world file (`pmtiles extract`) and make a sketch from it, next to the same city from Overpass | Streets, water and the kind of neighbourhood look as good      |
| 2. Reader  | A second reader next to `osm.ts`: tiles in, the same sketch out. Shapes cut up by tiles are joined again              | The tests of `osm.ts` pass on it, for three cities             |
| 3. Host    | The file on a plain file server that can send parts of a file. Asked for in a homelab thread                          | The page works with only the addresses in `sources.ts` changed |
| 4. Picture | Draw the map you pick from out of the same file, so the OpenStreetMap tiles are not needed either                     | No request goes to a free server except the search             |
| 5. Refresh | A new file now and then, by hand. A saved sketch never changes                                                        | -                                                              |

- When step 1 looks bad, the second choice is an own Overpass server for a few
  countries: nothing has to be rewritten, but it is not the whole world.
- Search can stay with Nominatim: a few questions a day fit its rules.
- Players never need any of this when a finished map is saved as a sketch and
  shipped with the game.

### Licence

OpenStreetMap data is free to use, also in a game, under the ODbL:

- "© OpenStreetMap contributors" has to be visible: a splash screen, the menu or
  the credits is fine for a game. The page shows it on every step.
- A sketch made from the data is most likely a "derivative database": whoever gets
  the game may ask for that sketch, under the same licence. The code, the art and
  the game itself stay ours. This is our reading, not legal advice.

The heights come from many countries. A game that ships such a map needs their full
list of credits, not only the short line on the page. Open-Meteo is CC-BY, and its
free service is not for a game that earns money.

## Tracing a map of another game

"Map… → Choose a picture" lays any picture under the drawing. It stays in the
browser, and is not saved or sent anywhere. The repo's rule still holds: we do not
ship an exact copy of another game's map.

## Known gaps

- Everything is on one level: highways cross streets, bridges have no towers.
- Roads go straight up a slope, however steep. The game does nothing with height yet.
- Rivers without banks on the map are left out, so jungles miss their small rivers.
- Tunnels are left out. Railway yards are there, the lines between them are not.
- Buildings follow the kind of neighbourhood, not the real outline or height.
- A drawn point cannot be moved afterwards; erase the line and draw it again.
- A part of the map that no road reaches stays on it. The page only warns.
- A map is too big for a link. Share it as a file.
