# Custom worlds: draw your own map

Track 1 of [worlds](README.md). You draw the big lines, and the map maker fills in the rest. The goal of the owner is to
recreate the worlds of GTA with it, and maybe other worlds too.

**In short:** the drawing board works, on a phone as well. What it makes is a map to look at and to test-drive. It is not a
place to play yet: traffic and police need a road network, and the lobby cannot open such a map.

**Easy page:** [Custom worlds](https://artifact.wijma.cloud/page/1fvqi6yo) (private). The same story in big letters, with a button
that reads aloud. Only there: a small drawing board that builds your town, live maps, and a card with a map for every GTA
world. Its source is [pages/custom.html](pages/custom.html).

![A drawn town with a river, seen from the side](pages/img/town-whole.webp)

_River Bend. Drawn: seven roads, five zones and a river. The rest came by itself._

## What works

| What you draw                                                                 | What comes out                                              |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------- |
| ![The drawing board with an island, roads and mountains](pages/img/draw.webp) | ![The same island as a finished map](pages/img/island.webp) |

| Tool              | What it makes                                                                           |
| ----------------- | --------------------------------------------------------------------------------------- |
| Road              | Highway, boulevard, avenue or street, or a tunnel. Snaps to roads that are close        |
| Zone              | 38 kinds in four groups. A later one lies on top                                        |
| Water, land, sand | Shapes. Start on land, or in the sea and draw the land yourself                         |
| River             | A line with a width. It runs down by itself and makes its own waterfalls                |
| Hill              | Hill, mountain or volcano, with a height                                                |
| Landmark          | One of 21. Tap to place, then turn it                                                   |
| Picture to trace  | Any picture under the drawing. You set how wide it is in km, and how much of it you see |
| Erase, undo       | Takes away one thing. Undo goes 60 steps back                                           |

- Drag to draw in one go, or tap point by point and press Done.
- The picture stays in the browser. It is not saved in the sketch and not sent anywhere.
- A map is shared as a file. It is too big for a link.

## The sketch file

Readable JSON, in metres. The middle of the map is 0, 0. x goes east and y goes south. `src/sketch/sketch.ts` has the exact
form, and checks every file that comes in.

| Field                         | What is in it                                                                          |
| ----------------------------- | -------------------------------------------------------------------------------------- |
| `name`, `width`, `height`     | At least 400 m, at most 12 km                                                          |
| `base`                        | `land`: stops at a hard edge. `water`: you draw the land, and the sea goes on for ever |
| `roads`                       | A line, the kind of road, and whether it is a tunnel                                   |
| `areas`                       | A shape with a zone. Later ones lie on top                                             |
| `cuts`                        | On a map of land: water. On a map of water: land                                       |
| `beaches`, `hills`, `rivers`  | Shapes with sand, shapes with a height, lines with a width                             |
| `falls`, `landmarks`, `names` | Single spots                                                                           |
| `wild`                        | What empty land is: a kind of nature. Left out: a town grows there                     |
| `relief`, `guess`, `credit`   | Filled in by a real place: heights, the kind of neighbourhood, and who to thank        |

## How a drawing becomes a town

| Step | What happens                                                                                   |
| ---- | ---------------------------------------------------------------------------------------------- |
| 1    | A road that ends within 25 m of the edge is pulled over it: it was meant to cross              |
| 2    | Hills are raised. Roads wind up where it is too steep, and the land is pressed flat under them |
| 3    | Every road gets its width. What is left between the roads becomes blocks                       |
| 4    | A big empty block gets small streets of its own                                                |
| 5    | Every block gets its zone from the drawing                                                     |
| 6    | The normal map maker fills the blocks: lots, houses, yards, trees                              |

A road over a river becomes a bridge. A straight line up a mountain becomes a road you can really drive:

| The hairpins made themselves                                  | A tunnel, drawn as one line                          | A drawn river that falls                  |
| ------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------- |
| ![Hairpins up a snowy mountain](pages/img/road-hairpins.webp) | ![The mouth of a tunnel](pages/img/road-tunnel.webp) | ![A waterfall](pages/img/river-fall.webp) |

The rules behind it are in [shared.md](shared.md#roads-and-water-in-the-hills).

## What we learned

- **Only the main roads are needed.** Seven roads, five zones and a river gave a whole town.
- **Bent blocks lost nearly all their houses.** Cutting them in two with a footpath in between fixed that.
- **Whole centimetres** for all shapes. Then every device should make the same map (`clip.ts`, with `clipper-lib`).
- **Loose roads are easy to miss.** The page warns when a part of the roads does not connect.
- **Exits that lie on top of each other count once**, such as the two halves of a highway.
- **Zones need several kinds of homes.** Only rich and poor was not enough to make a place recognisable.

## The worlds of GTA

What we know of each, from the [map study](../map-study.md) of an earlier thread. Those sizes are fan estimates and often
differ by 20%. "As a square" is the root of the whole area. The drawing board takes at most 12 km.

| World               | Whole area     | As a square | Land                                   | What it needs that we do not have                            |
| ------------------- | -------------- | ----------- | -------------------------------------- | ------------------------------------------------------------ |
| GTA 2, one district | about 1 km²    | 1 km        | One piece, flat, water at the edge     | Roads above each other                                       |
| GTA 1, one city     | about 1 km²    | 1 km        | Three pieces and islets, short bridges | Several islands, a train loop                                |
| GTA III             | 8.1 km²        | 2.8 km      | Three islands in a row, hills          | Several islands, bridges of 610 and 750 m, an elevated train |
| Vice City           | 9.1 km²        | 3 km        | Two long islands and six islets        | Several islands, an airport                                  |
| San Andreas         | 38 km²         | 6.2 km      | One state, three cities, a mountain    | Interchanges, three airports, a railway                      |
| GTA IV              | 16 km²         | 4 km        | Four big and three tiny islands        | Several islands, elevated highways, a metro                  |
| GTA V               | 76 km²         | 8.7 km      | One island: a city and a lot of nature | Interchanges, an airport, much more variety in the wild      |
| GTA VI              | 150 to 175 km² | 12 to 13 km | Mainland, a beach strip, a row of keys | A bigger limit than 12 km, and causeways                     |

What we have already, and what to mind:

| World               | We have                                 | Mind                                                            |
| ------------------- | --------------------------------------- | --------------------------------------------------------------- |
| GTA 2, one district | Streets and zones, life size            | The best one to start with: small and flat                      |
| GTA 1, one city     | Streets and zones, water and bridges    | A good second one: still small, and it asks for several islands |
| GTA III             | Hills, tunnels, zones                   | The first real test of a big world                              |
| Vice City           | Beaches, zones                          | Look up again where downtown lies, see below                    |
| San Andreas         | Mountains, desert, woods, winding roads | The land is what we are good at now                             |
| GTA IV              | City blocks, parks                      | Nearly all of it is city, so first measure how a phone holds up |
| GTA V               | Mountains, wild land, one island        | It fits. The question is whether a phone can draw it            |
| GTA VI              | Marsh, beaches                          | The only one that is too big                                    |

- **Everything up to GTA V fits at life size.** That was a surprise: 12 km is more than enough.
- **Start small.** One district of GTA 2 is 1 km, flat, and made for a camera from above. It shows soonest whether the whole
  way works, from drawing to playing. This is advice, not decided.
- **Do not trust our sketch of Vice City.** Its downtown lies in the wrong half ([map study](../map-study.md), section 3).
- **There are 14 presets already** that follow a GTA map (row 170). They take the feel of one: how many islands, which road
  plan. They are not the map itself, and that is what this track adds.
- The study has blocks, road widths, zones per region and a grid of zones for each world. It is the place to begin a
  drawing.

How close a recreated world may come to the original is question 267. Today row 47 and the rules of the repo say: inspired by,
with no copied places, names or exact content. The owner settles that in the thread that picks this up.

## What is missing before you can play on a drawn map

| Missing                    | Why it matters                                                                                                                               |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| A network of roads         | Traffic, police, ambulances and the way to a goal all read `Ground.roads` and `Ground.streets` of the game. A drawing only makes shapes      |
| The new parts of an island | An island in the game now also has districts, transit, crossings, waters and viaducts. A sketch may leave most empty, but they must be there |
| A way into the lobby       | A level file can hold any finished city. But the lobby cannot pick one ([not there yet](../into-the-game.md#not-there-yet))                  |
| Several islands            | A drawing is one island, also when you draw three. So there is one downtown and one set of banks and hospitals                               |
| Moving a point             | You erase the line and draw it again. For tracing a whole world this is the worst gap                                                        |
| Placing things that matter | Bank, safehouse, hospital and police come by themselves. You cannot say where                                                                |
| Roads above each other     | A highway crosses a street at the same height. See L11 in the [feedback](../feedback.md#for-later)                                           |
| Kinds of coast             | Only sand. The game has seven kinds, such as quay, sea wall and cliff                                                                        |

### The edge of the world

| On land: barriers, and then nothing                                         | The corner of a map                                                      |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| ![A road ends at barriers with nothing behind it](pages/img/edge-town.webp) | ![The corner of a map, with black behind it](pages/img/edge-corner.webp) |

An island is easier: there the sea goes on for ever. For land our advice is fog. More in
[shared.md](shared.md#the-edge-of-a-map).

## Tasks

In this order. S, M and L say how big a task is compared with the others.

| #   | Task                       | Size | Needs | Done when                                                                                              |
| --- | -------------------------- | ---- | ----- | ------------------------------------------------------------------------------------------------------ |
| C0  | PR 53 up to date           | L    | -     | The drawing page works on the newest game. Steps: [shared.md](shared.md#bring-pr-53-up-to-date)        |
| C1  | A network from the drawing | L    | C0    | Traffic, police and the arrow to a goal work on River Bend, the example town                           |
| C2  | Play on it with friends    | M    | C1    | Save a drawing as a level file, pick it in the lobby, and a second player gets it too                  |
| C3  | Drawing gets precise       | M    | C0    | Move, add and delete points. Set the size of a picture by tapping two points and typing the distance   |
| C4  | The first world            | M    | C2 C3 | One small world, about 1 km, that you can play from start to end                                       |
| C5  | Several islands            | L    | C1    | Each piece of land has its own name, downtown, bank, hospital and safehouse                            |
| C6  | Place what matters         | M    | C1    | A tool for bank, safehouse, hospital, police, airport and stops. What you do not place comes by itself |
| C7  | Coast by hand              | M    | C0    | Choose quay, wall, cliff, rocks or marsh along a stretch of the shore                                  |
| C8  | Roads above each other     | L    | C1    | A highway over a street, with ramps, and traffic that uses it                                          |
| C9  | Bigger worlds              | L    | C5    | GTA III or IV in size, and still smooth on a phone                                                     |

### Notes for whoever starts

- **C1.** The game makes its network from the edges of the big blocks (`makeNetwork` in `map/network.ts`). A drawing has
  something better: the middle lines of its roads. Cut them where they meet, join ends that are closer than 1.5 m, and add a
  point about every 45 metres. Do the same with the small streets that fill a big block. Leave tunnels out at first.
- **C1.** Test it with a car that finds its way from every corner of the map to every other one.
- **C2.** `packLevel` takes any whole city, so it needs no new file format. It also wants the settings the map was made with.
  A drawing has `SKETCH_DEFAULTS`. Keep the sketch next to the level file: a level cannot be turned back into a drawing.
- **C2.** The biggest level was 6.5 MB. Measure a drawn world of 6 km before going further.
- **C3.** `snap` and `erase` in `sketcher/edit.ts` already find the closest point and line. Moving is the same search, with a
  drag after it. Roads that share a point have to move together.
- **C5.** `cuts` on a map of water are the pieces of land. One `Island` per piece fits how the game works. Roads over water
  between two pieces become a `Bridge`, and the game draws six kinds of those already.
- **C8.** The game still has the code for highways on legs, switched off because it looked like a deck on top of a street
  (feedback 105). A drawing can do better, because you draw where it goes.

## Files on the branch

| File                                | What                                                                |
| ----------------------------------- | ------------------------------------------------------------------- |
| `src/sketch/sketch.ts`              | The file format and its checks                                      |
| `src/sketch/city.ts`                | From sketch to city                                                 |
| `src/sketch/clip.ts`                | Adding and subtracting shapes                                       |
| `src/sketcher/Board.tsx`, `edit.ts` | The drawing board, snapping and erasing                             |
| `src/sketcher/example.ts`           | River Bend, the mountain island, and one of every zone and landmark |
| `src/sketch/sketch.test.ts`         | The tests                                                           |

Command line: `npm run map -w @games/crime-or-die -- sketch my-map.json` makes pictures of a saved drawing. `sketch example`,
`sketch mountain`, `sketch zones` and `sketch landmarks` are built in.
