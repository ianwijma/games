# Crime or Die: map generator

Status: chunk 1 and the variety step are built (rows 155 to 166 in
[decisions.md](decisions.md)).
What a map must contain is in [map.md](map.md). This page is about the tool that
makes and shows it. Wireframes: [mockups/map-generator/](mockups/map-generator/).

## Open it

- On your machine: `npm run dev`, then `http://localhost:3000/crime-or-die/map/`.
- On a phone: put the `preview` label on a pull request and open
  `/crime-or-die/map/` on its preview site.
- It is never part of a release: the file is called `page.preview.tsx`, and
  `scripts/check-test-tools.mjs` checks it.

## Parts

| Part       | Where                             | Job                                                          |
| ---------- | --------------------------------- | ------------------------------------------------------------ |
| Settings   | `games/crime-or-die/src/map`      | One list with every setting: name, limits, default           |
| Map maker  | `games/crime-or-die/src/map`      | Settings in, city out. Pure code, no screen                  |
| Map drawer | `games/crime-or-die/src/draw`     | Draws a city from far away to street level. No panels        |
| Page       | `games/crime-or-die/src/designer` | Panels, Regenerate, Share. The game won't need it            |
| CLI        | `games/crime-or-die/cli`          | Pictures, comparisons and checks from the command line       |

The game will use the first three as they are: `makeCity(settings)` gives the
city, `CityView` draws it.

## Command line

`npm run map -w @games/crime-or-die -- <command>`. It takes every setting of the
page by its full name, a preset, or a link from the page. Pictures land in
`~/.cache/crime-map`.

| Command                              | What it does                                                                            |
| ------------------------------------ | --------------------------------------------------------------------------------------- |
| `help`                               | All commands and options                                                                |
| `tour --as walker`                   | A picture of every sort of place, glued into sheets. Also `driver` and `bird`           |
| `shot street:downtown bridge:arch#2` | One picture per place. Also coordinates, such as `300,-200,180`                         |
| `save before`, `compare before`      | Keeps a tour, and later puts the same spots next to it. Do this around every change     |
| `check --seeds 40`                   | Makes many maps and reports what makes no sense: things in walls, on roads or in ponds  |
| `info`, `places`, `settings`         | The map in numbers, every place by name, every setting with its range                   |
| `browsers`                           | Makes the map in Chromium, Firefox and WebKit, and fails when they are not the same map |

`cli/inspect.ts` holds the checks. A test runs them on every preset.

## How it works

| Topic        | How                                                                                                                                                                                                                                                                              |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New setting  | Add one entry to `settings.ts` and use it in the map maker. The panel, the link and "Surprise me" pick it up.                                                                                                                                                                    |
| Link         | Every setting by its full name, also the unchanged ones, so a new default never changes an old link. Also where you look. The QR code leaves the defaults out, to stay small.                                                                                                    |
| Limits       | The slider covers the normal range. The number box takes far more. Stop ends a run that takes too long.                                                                                                                                                                          |
| Same map     | Only maths that is the same in every browser, and a test that guards it. The page shows a map code: same code = same map. Checked on 2026-12-22 in Chromium, Firefox and WebKit.                                                                                                 |
| Old links    | When the map maker changes, an old link can give another map. Raise `GENERATOR_VERSION` in `link.ts`: the page then warns. Until chunk 4 there is no way to keep a map for good.                                                                                                 |
| Map code     | A link also carries the map code. Open it after a change to the generator, and the page says so when the map is no longer the same.                                                                                                                                              |
| Presets      | Own presets live in the browser, and go in and out as a JSON file (`designer/shelf.ts`). A preset holds the map settings, not the look.                                                                                                                                          |
| Road plans   | Loop and spokes, shore ring, cross, main street, or none. Roads cross in the centre; a loop always goes round the whole downtown (row 165). In the map study no game has a small roundabout there: they use a loop round downtown, a ring near the coast, or two crossing roads. |
| Parks        | `parks.ts` lays out sports, walking and forest parks. Close to downtown they are paved, lit and have more courts; further out they get a pond, dirt paths and bigger fields.                                                                                                     |
| Blocks       | Main roads cut the island in big blocks, each big block gets a zone, streets cut it in blocks, blocks become lots. Whatever is city and not a block is road.                                                                                                                     |
| Curves       | The whole map is bent a little at the end, everywhere in the same way, so roads and blocks keep fitting.                                                                                                                                                                         |
| Small things | Lamps, hydrants, trees, cars and people are never stored. Each patch of 250 m works out its own from the seed when you look at it.                                                                                                                                               |
| Drawing      | Plain WebGL 2 in a few small files. The camera looks straight down, so tall buildings lean outward by themselves (row 12). No drawing library: less to download on a phone.                                                                                                      |
| Designs      | `map/designs.ts` lists 35 buildings as boxes, with how often each stands in which zone. Never three the same in a row, and one landmark tower per island. `draw/art.ts` gives them their colours, windows and roof under the same name. A new building is one entry in each.      |
| Lots         | `map/yards.ts` dresses what is around a building (fences, driveways, pools, containers) and gives every open lot a use, such as a car park, market, building site or playground. It also puts the rubbish in the alleys.                                                         |
| Shore        | `map/shore.ts` fills the strip between the coast road and the sea: a beach with a pier and a marina, a harbour with cranes and ships, or a green coast with a footpath and a lighthouse.                                                                                         |
| Bridges      | Six kinds. The road and the length decide which ones fit, and bridges after each other always differ. `draw/bridges.ts` builds the towers, cables and arches.                                                                                                                    |
| Things       | `draw/props.ts` says what each small thing looks like: a pixel picture from `draw/sprites.ts`, solid boxes, or both. Changing one changes it on the whole map.                                                                                                                   |

## Chunks

| #   | Chunk             | What is in it                                                                                                                                                                                                                                                                                          | State |
| --- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- |
| 1   | A city end to end | The page, link, presets, any number of islands, coast with a harbour bay, bridges, zones, 4 main road plans, streets, blocks, alleys, hidden courts, 3 kinds of park, lots, one building per zone, lamps, hydrants, bins, benches, trees, parked cars, standing people, light over the day, speed test | Built |
| 1b  | Variety           | 35 building designs, 6 kinds of bridge, beaches, harbours, back alleys, gardens, uses for open lots, crops, and the command line tool                                                                                                                                                                  | Built |
| 2   | The full recipe   | The rest of map.md: the 2 other road plans, river, storm channel, hills with height, airport, transit, jumps, banking spots, safehouses, landmarks, district themes. The map score, with failed checks shown on the map                                                                                | Next  |
| 3   | Life and art      | Cars that drive, people that walk, trams, boats, more buildings per zone, a page to look at one building up close, walk or drive around yourself                                                                                                                                                       | Later |
| 4   | Into the game     | Save a map as a level file that never changes, the game loads it, walls and roads the game can use, speed work for phones                                                                                                                                                                              | Later |

## Ideas (proposed)

In chunk 1 already, to be confirmed by the owner: Surprise me with locks, a
reroll per step, regenerate while changing, undo with the browser's back button,
own presets, a speed test, a QR code, zone colours.

| Idea               | What it does                                                         | Chunk |
| ------------------ | -------------------------------------------------------------------- | ----- |
| Colour layers      | Road types, spots far from a road, drive time from a point           | 2     |
| Compare            | Two maps side by side, moving together                               | 2     |
| Stress buttons     | Everything times 10 or times 100                                     | 2     |
| Weather            | Rain, fog, wet streets                                               | 3     |
| Paint over the map | Move a road or fix one block by hand. Bigger than it looks; may wait | later |

Added in the variety step, to be confirmed too: a verge with a crash barrier
along highways, a landmark tower per island, crops and windmills in the
countryside, settings for everything new.

## Known gaps

- Highways cross streets at ground level. No ramps or interchanges yet.
- Street things are counted over the whole map. More islands with the same
  numbers means emptier streets; the presets have their own numbers for this.
- A bridge that meets the coast road at a sharp angle looks untidy there.
- Two bridges of one island can cross each other's path on wild settings.
- Countryside is flat.
- Measured on one desktop computer only. How a phone copes is not known yet.
