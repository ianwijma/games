# What drawn and real worlds share

Under both tracks of [worlds](README.md): the ground, the roads, the water, the weather, and what it takes to get the branch of
[PR 53](https://github.com/ianwijma/games/pull/53) up to date.

## What the game has now, and what only the branch has

Compared on 2026-12-29, with `develop` at `68ed961`.

| Topic         | In the game now                                      | Only on the branch                                                  | Advice                                                    |
| ------------- | ---------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------- |
| Sketch, board | -                                                    | All of it                                                           | Take it                                                   |
| Real places   | -                                                    | All of it                                                           | Take it                                                   |
| Heights       | One grid with gentle hills. A car does not feel them | Real mountains. Slopes, jumps and a camera that rises with the land | Keep the grid of the game, and add the rest               |
| Nature        | Seven kinds, as plots in the countryside             | 17 kinds that run into each other, by climate                       | Keep the seven of the game. Add only those that are new   |
| Homes, work   | 10 zones, and 20 district themes                     | 12 more zones, such as old town, desert town and shanty town        | Take them, at the end of the list                         |
| Rivers        | One river and a storm channel, made by the map maker | Any line you draw, with waterfalls                                  | Two ways. Both can stay: one makes, one follows a drawing |
| Bridges       | Six kinds between islands, low ones over a river     | Over any water, and over a gorge                                    | Use those of the game wherever they fit                   |
| Tunnels       | -                                                    | Roads under the ground, with a mouth at both ends                   | Take it                                                   |
| Weather       | Nine kinds that change with the clock                | Sandstorm, ash and tropical storm, and "belongs here" per climate   | Keep the game's. Add ash and sand to it later             |
| Landmarks     | One per district theme, our own                      | 21 famous ones                                                      | Take them, under another file name                        |
| Car           | 49 vehicles with real handling                       | A test car                                                          | Drop it. Keep its rules for slopes and jumps              |
| Level file    | Yes                                                  | -                                                                   | A drawn map is saved with it                              |

## Bring PR 53 up to date

Decided by the owner on 2026-12-29 (row 477), as work for a thread of its own. This is what we found when trying the merge
without keeping it.

**The size of it**

| What                             | Number                                                                                                                     |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Behind `develop`                 | 336 commits                                                                                                                |
| Files that clash                 | 29 with code or packages, and 2 documents                                                                                  |
| Worst ones                       | `draw/view.ts` (21 spots), `draw/shaders.ts` (14), `map/lots.ts` (7)                                                       |
| Files only the branch has        | `src/sketch` and `src/sketcher`: more than half of its 10,400 new lines                                                    |
| Made by both, with the same name | `map/landmarks.ts`, `map/terrain.ts`, `draw/weather.ts`, `draw/props-landmarks.ts`, `draw/props-nature.ts`, `drive/car.ts` |

**Steps that keep it small**

| #   | Step                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Merge `develop` into the branch. In every file that both changed, take the one of `develop`. The game that is played wins                               |
| 2   | Keep `src/sketch`, `src/sketcher`, their page and `clipper-lib`. They clash with nothing                                                                |
| 3   | Make `src/sketch` build against the new types, first **flat**: no hills, weather, rivers, tunnels or landmarks. Check: River Bend looks as before       |
| 4   | Put back one topic at a time, each in a commit of its own: zones, heights, roads in hills, rivers, tunnels, famous landmarks, the last kinds of weather |
| 5   | Take `src/drive` of the branch out. Let the button "Drive" use a car of the game                                                                        |
| 6   | Only then the network of roads (task C1)                                                                                                                |

**Traps**

- **Zone 9 is taken.** On the branch new zones begin at number 9. In the game 9 is `airport` now, and places all over the code
  count on it. Put the new ones behind it. Level files know zones by name, so old levels stay good.
- **`Terrain` has another form.** Branch: `across`, `down`, `heights`, and a second grid `zones` with what grows there. Game:
  `wide`, `high`, `up`. Outside its grid the game is flat, the branch goes on with the nearest edge.
- **`Ground` got nine new fields.** The branch fills in `blocks` and `labels`. Now there are also waters, crossings, districts,
  two networks, transit, viaducts and a bus station. `level/check.ts` tells you what is not whole.
- **`buildLots` wants more.** It takes the coasts, bridges, terrain and the whole `Ground` now, and it reads `hill`, `airport`
  and `mean` of the plan. The branch hands it a plan that is mostly made up.
- **The same numbers mean other things.** `PATH` 27 to 29 are `river`, `foam` and `rapids` on the branch, and `river`, `bank`
  and `stones` in the game. Take care with every number that is stored.
- **`src/map` must be the same everywhere.** No `Math.sin` or `**` in there. Use `num.ts`, and check with the command `browsers`.
- **`clipper-lib` 6.4.2** is a new dependency. It was compared in Node and Chromium, not yet in Firefox and Safari.
- **CI on the branch is red** because of the formatter: two errors, one of them the layout of `map-from-sketch.md`. This folder
  replaces that page, so delete it there.
- **Two sets of rows and questions.** Rows 173 to 176 and questions 136 and 140 to 142 of the branch are rows 472 to 475 and
  questions 263 to 266 here. Drop the changes of the branch in those files.

**Good to check after every step**

- `npm run map -w @games/crime-or-die -- sketch example`, and look at the picture.
- The tests in `sketch.test.ts` and `drive.test.ts` on the branch. They hold every mistake we made once.
- `check --seeds 40`: the islands of the map maker may not change.

## Zones

The branch has 38: the 9 of that time, and 29 for the rest of the world.

| Homes                  | Work and shops        | Land in use | Nature                                 |
| ---------------------- | --------------------- | ----------- | -------------------------------------- |
| Old town, city blocks  | Schools and hospitals | Cemetery    | Grassland, woodland, wetland, mangrove |
| Row houses, apartments | Shopping centre       | Square      | Jungle, savanna, bushland, pine forest |
| Desert town (medina)   | Railway               | Rice fields | Sand desert, red desert, salt flat     |
| Shanty town, village   |                       | Plantation  | Tundra, snow and ice, rock, lava field |

- New zones go at the end of the list. Then every map from before stays the same.
- Nature has no pavement and no straight borders: one kind runs over into the next in loose patches.
- Every zone has one look. The owner wants more kinds ([research 38](../research/38-more-zones.md)).

### What grows where

The average of a whole year, and 6.5 degrees colder for every kilometre up.

| Temperature | Little rain | Some rain               | Much rain              |
| ----------- | ----------- | ----------------------- | ---------------------- |
| Above 18°   | Desert      | Savanna or bushland     | Jungle, from 1,000 mm  |
| 6° to 18°   | Desert      | Bushland                | Grassland, from 480 mm |
| 0° to 6°    | Tundra      | Pine forest from 350 mm | Pine forest            |
| −7° to 0°   | Tundra      | Tundra                  | Snow, above 1,800 mm   |
| Below −7°   | Bare rock   | Snow, from 150 mm       | Snow                   |

Near a volcano bare ground is lava. In Australia, the Kalahari and the American southwest sand and rock are red. In mild countries
people made meadows of most woods, so empty land becomes grass and the woods come from the map.

## Heights

- A grid over the whole map with a point every 12 to 31 m, at most 385 points wide.
- The graphics card gets the same grid, and every drawing step looks up the height there. So nothing floats.
- The camera hangs above the land under it. A mountain comes towards you when you drive up.
- Big flat shapes must be cut in small triangles, or they do not follow the hills.
- Light from one side, and bare rock on steep slopes, do more for the feeling of height than the lean of the camera.

## Roads and water in the hills

All in `src/sketch/shape-land.ts`. The order matters.

| Step        | Rule                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| Hairpins    | Steeper than 17%: wind up at about 11.5%. A bend every 48 m, at most 120 m to the side. Never a highway |
| Level roads | The land lies flat across a road and smooth along it. Also under every landmark                         |
| Rivers      | Cut a bed, run nearly level, then fall 9 to 42 m, again and again                                       |
| Wide falls  | Too soft in the height data, so the edge is sharpened where the map has a waterfall                     |
| Bridges     | Every road over water, from solid ground to solid ground                                                |
| Tunnels     | Go under everything. In a tunnel you see the car through the ground                                     |

- Water always runs down, whichever way you drew it.
- Hairpins zigzag evenly. They do not look for the easiest way round a mountain.
- An autopilot drives all hairpins to the top in a test.

## The edge of a map

| Kind of map              | Behind the edge | Roads over the edge                                |
| ------------------------ | --------------- | -------------------------------------------------- |
| On land                  | Nothing, black  | Cones at 10 m, and a barrier every 3.2 m across it |
| In the sea, or an island | The sea         | Stop at the coast                                  |

- The whole map can be one flat island with a square coast. Then all code for islands works on it.
- A road that ends exactly on the edge needs a barrier too. That was a bug, and there is a test.
- No wall where water runs over the edge, or a river looks dammed.
- Only roads are closed. On foot or over grass nothing shows that you cannot go on.

Ideas, not built: fog that gets thicker, simple houses behind the edge, mountains or woods around it, a tunnel or toll gate for
highways, or everything outside under water. Our advice is fog first (question 266).

## Weather, landmarks and driving

| What      | What we learned                                                                                                       |
| --------- | --------------------------------------------------------------------------------------------------------------------- |
| Weather   | What falls is half the work. Puddles, white roofs and dust make it believable. From high up you see clouds, not drops |
| Lightning | One soft flash. Fast flashing can hurt people                                                                         |
| Grip left | Rain 72%, tropical storm 58%, snow 38%, sandstorm 68%, fog 92%, ash 60%                                               |
| Landmarks | You see them from above, so the roof matters most. Tall ones work best: they lean, so you see their side              |
| Landmarks | Made of boxes in code, no picture files. Modern ones (Opera House, Skytree, Tokyo Tower) need a legal check first     |
| Slopes    | With real gravity you hardly notice a hill. Twice as strong was our choice. Nobody has judged it by hand yet          |
| Jumps     | The car needs springs, or it takes off at every bump. The longest jump was 8.2 s                                      |

## What made it fast

| Slow part        | Fix                                                    | Result        |
| ---------------- | ------------------------------------------------------ | ------------- |
| Manhattan        | Only compare shapes that are close to each other       | 11 s → 0.9 s  |
| Hawaii           | Leave out points you cannot see                        | 15 s → 2 s    |
| Bali             | Do not cut out nature that comes back anyway           | 8.3 s → 1.0 s |
| Coast of Iceland | Look up which piece starts where, instead of searching | stuck → 3.6 s |

## Looking from the side

For the pages we tilted the camera of the game. The same map holds up much better than we expected. It is not in the game or
on the branch: [pages/tools/build.mjs](pages/tools/build.mjs) changes a few lines of the drawer while it bundles. It could be a
flight over the city at the start, or pictures for a menu. Behind high mountains it goes wrong, because the ground is drawn
flat, one layer over the other.

## Never checked

- Speed on a real phone, with hills and weather.
- The same map in Firefox and Safari.
- How driving in the hills feels to a person.

## Habits that paid off

- One file format in the middle.
- **Look at a picture after every step.** Numbers never showed the knot at Stelvio, the grey castle or the falls in the Seine.
- Look from the side too. The opera house was a pile of blocks, and from above nobody saw it.
