# Crime or Die: map generator

Status: chunk 1, the variety step, the shores step, chunk 2 and the first version
of chunk 3 are built (rows 155 to 193 in [decisions.md](decisions.md), rows 194 to
221 in [decisions-2.md](decisions-2.md)). What the owner says while testing is in
[feedback.md](feedback.md).
What a map must contain is in [map.md](map.md). This page is about the tool that
makes and shows it. Wireframes: [mockups/map-generator/](mockups/map-generator/).

## Open it

- On your machine: `npm run dev`, then `http://localhost:3000/crime-or-die/map/`.
- On a phone: put the `preview` label on a pull request and open
  `/crime-or-die/map/` on its preview site.
- This page is never part of a release: the file is called `page.preview.tsx`, and
  `scripts/check-test-tools.mjs` checks it. The map maker itself is: it opens from the
  lobby of the game.

## Parts

| Part       | Where                             | Job                                                    |
| ---------- | --------------------------------- | ------------------------------------------------------ |
| Settings   | `games/crime-or-die/src/map`      | One list with every setting: name, limits, default     |
| Map maker  | `games/crime-or-die/src/map`      | Settings in, city out. Pure code, no screen            |
| Map drawer | `games/crime-or-die/src/draw`     | Draws a city from far away to street level. No panels  |
| Driving    | `games/crime-or-die/src/drive`    | How a car drives, and the list of 49 vehicles          |
| Traffic    | `games/crime-or-die/src/traffic`  | Cars, people, traffic lights, tractors and boats       |
| Sky        | `games/crime-or-die/src/sky`      | The light of the day and the weather                   |
| Shops      | `games/crime-or-die/src/shops`    | 113 kinds of shops, malls, food carts, and each room   |
| Play       | `games/crime-or-die/src/play`     | Somebody who walks, steals, drives, crashes and buys   |
| Levels     | `games/crime-or-die/src/level`    | A finished map as a file that never changes, and back  |
| Score      | `games/crime-or-die/src/score`    | How good a map is to play on, rule by rule             |
| Page       | `games/crime-or-die/src/designer` | Panels, Regenerate, Share. The game won't need it      |
| CLI        | `games/crime-or-die/cli`          | Pictures, comparisons and checks from the command line |

The game will use all but the last three as they are: `makeCity(settings)` gives
the city, `CityView` draws it. Driving, traffic, sky, shops and play know nothing
about a screen, so a host can run them.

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
| `score`, `score --seeds 20`          | How good the map is to play on, rule by rule, or the mean of many maps                  |
| `info`, `places`, `settings`         | The map in numbers, every place by name, every setting with its range                   |
| `browsers`                           | Makes the map in Chromium, Firefox and WebKit, and fails when they are not the same map |
| `presets`                            | Every preset as a whole map, glued into sheets                                          |
| `crowd`                              | How full every preset is, compared with the first one                                   |
| `link`                               | The same map as a link for the page and as a command. Works both ways                   |
| `level save city`, `level info city` | Keeps this map as a level file that never changes, and tells what is in such a file     |
| `guide`                              | A web page about this tool, with a builder that turns links into commands and back      |

After a change that moves the whole map, `compare before --by kind` puts the same
kind of place next to each other instead of the same spot.

`--level city.codmap` is another way to say which map, for `shot`, `tour`, `places`,
`info` and `score`. Settings of the look still count, such as `--time-of-day 12`.

The page of `guide` comes from `cli/guide.html`, with the real settings, presets
and pictures filled in. Make it again after a new setting.

The names are the same everywhere: `?island-count=4&time-of-day=12` in a link is
`--island-count 4 --time-of-day 12` here. You can also paste a whole link as a
loose word, in quotes.

`cli/inspect.ts` holds the checks. A test runs them on every preset.

## How it works

| Topic        | How                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New setting  | Add one entry to `settings.ts` and use it in the map maker. The panel, the link and "Surprise me" pick it up. Does its usual value give another map than before? Then also a line in `LATER` of `link.ts`, or every older link and save gets the new thing. It says there what to write.                                                                                                                                                           |
| Link         | Every setting by its full name, also the unchanged ones, so a new default never changes an old link. Also where you look. The QR code leaves the defaults out, to stay small.                                                                                                                                                                                                                                                                      |
| Limits       | The slider covers the normal range. The number box takes far more. Stop ends a run that takes too long.                                                                                                                                                                                                                                                                                                                                            |
| Same map     | Only maths that is the same in every browser, and a test that guards it. The page shows a map code: same code = same map. Checked on 2026-12-22 in Chromium, Firefox and WebKit.                                                                                                                                                                                                                                                                   |
| While it is made | `generate` hands out a city in steps: the coasts, and then the ground and the buildings of each island. Ask for `rough`, as the map maker does through the helper, and the coasts come once more before all of that, as soon as the islands have a place. Those have no bridges, hills or islands without a bridge yet. A piece can lie a bit beside where it ends up: in most cities up to 100 m, on very steep ones up to 330. The city is the same with it. |
| Old links    | When the map maker changes, an old link can give another map. A link says which release made its map (`release=0.9.0`, in a preview `0.8.0-pr-123`), so the page warns by itself and there is no number to raise. Up to 0.8.0 that was a number, `generator=18`, and those still open. To keep a map for good, save it as a level.                                                                                                                 |
| Levels       | `level/` puts a finished map in a `.codmap` file and gets exactly the same map out of it: see [into-the-game.md](into-the-game.md). On the page that is in the menu "Share or save". An open level does not follow the settings. Regenerate, a preset or going back leaves it.                                                                                                                                                                     |
| Map code     | A link also carries the map code. Open it after a change to the generator, and the page says so when the map is no longer the same.                                                                                                                                                                                                                                                                                                                |
| Presets      | Own presets live in the browser, and go in and out as a JSON file (`maker/shelf.ts`). A preset holds the map settings, not the look.                                                                                                                                                                                                                                                                                                               |
| Road plans   | Loop and spokes, shore ring, cross, trunk along the coast, highways along the river, main street, or none. Roads cross in the centre; a loop always goes round the whole downtown (row 165). In the map study no game has a small roundabout there: they use a loop round downtown, a ring near the coast, or two crossing roads.                                                                                                                  |
| Parks        | `parks.ts` lays out walking and forest parks, `sports.ts` sports parks. Close to downtown they are paved, lit and have more courts; further out they get a pond, dirt paths and bigger fields.                                                                                                                                                                                                                                                     |
| Sports parks | One plan: a main path with a square, fields in rows along it, courts of one kind inside one fence, a loop round it all (row 168). It tries 25 places for the square and keeps the best. Per sport you set how many parks have it, and the least and the most in one park.                                                                                                                                                                          |
| Blocks       | Main roads cut the island in big blocks, each big block gets a zone, streets cut it in blocks, blocks become lots. Whatever is city and not a block is road.                                                                                                                                                                                                                                                                                       |
| Dirt roads   | `map/trails.ts`: a road with open land on both sides, and wild land on one of them, is of dirt. It follows from the finished map, so nothing is stored and no old map changes. One lane each way, less grip, no lamps and no parked cars. A road with a bus, a tram, a stop or stairs to the metro stays an avenue. Everything that has to do with a road asks there.                                                                              |
| Beaches      | `map/beaches.ts`: every bay is a beach with towels, with dunes, a wild one or one with fishing boats (row 462). It follows from the finished map too. What lies behind the coast road decides which, a funfair always has towels, and with five beaches a city has every kind. `map/flotsam.ts` lays things on them. Everything that has to do with a beach asks there.                                                                            |
| Curves       | The whole map is bent a little at the end, everywhere in the same way, so roads and blocks keep fitting.                                                                                                                                                                                                                                                                                                                                           |
| Small things | Lamps, hydrants, trees, cars and people are never stored. Each patch of 125 m works out its own from the seed when you look at it.                                                                                                                                                                                                                                                                                                                 |
| Drawing      | Plain WebGL 2 in a few small files. The camera looks straight down, so tall buildings lean outward by themselves (row 12). No drawing library: less to download on a phone.                                                                                                                                                                                                                                                                        |
| Cars, people | Never part of a map. A map has places where one can stand, and the page shows examples there. The game turns `show-cars` and `show-people` off and fills the same places itself (row 171): `SPOT_LIFE` and `Life` in `things.ts`.                                                                                                                                                                                                                  |
| Designs      | `map/designs.ts` lists 88 buildings as boxes, with how often each stands in which zone. Never three the same in a row, and one landmark tower per island. `draw/paint/` gives them their colours, windows and roof under the same name. A new building is one entry in each.                                                                                                                                                                       |
| Lots         | `map/lots/` says what each block becomes, and puts a building on every lot. `map/yards.ts` dresses what is around it (fences, driveways, pools, containers) and puts the rubbish in the alleys. `map/yards/open.ts` gives every open lot a use, such as a car park, market, building site or playground.                                                                                                                                           |
| Coast        | `map/coast.ts` cuts the coast in stretches: beach, green shore with coves, cliffs, sea wall, rock bank, marsh, harbour. The road is smooth and the water is not, so the strip between them gets its own width everywhere. Sand gets narrower until it is gone.                                                                                                                                                                                     |
| Shore        | `map/shore.ts` dresses each stretch: towels and palms, a footpath, viewpoints, a promenade, boardwalks, a lighthouse. `map/piers.ts` builds small piers, marinas and the funfair pier with a roller coaster and a wheel.                                                                                                                                                                                                                           |
| Harbour      | `map/harbour.ts` puts a terminal behind every straight quay: ten kinds, never two alike next to each other, containers at the longest. Rails, gates and light masts behind them. The zones `industry`, `waterfront` and `poor-side` lie closest to it.                                                                                                                                                                                             |
| Shops        | `map/shops.ts` puts tables, racks, fruit and signs in front of shops, and bars, pools, gardens, solar panels and machines on roofs.                                                                                                                                                                                                                                                                                                                |
| Islets       | Tiny islands with one use each, such as villas, a park or a works. They lie between the big ones, often as a stepping stone for a bridge.                                                                                                                                                                                                                                                                                                          |
| Bridges      | Six kinds. The road and the length decide which ones fit, and bridges after each other always differ. `draw/bridges.ts` builds the towers, cables and arches.                                                                                                                                                                                                                                                                                      |
| Things       | `draw/props.ts` says what each small thing looks like: a pixel picture from `draw/sprites.ts`, solid boxes, or both. Changing one changes it on the whole map.                                                                                                                                                                                                                                                                                     |
| Water inland | `map/rivers.ts` lays a river and a dry storm channel, three routes each. It tries many and keeps the one that crosses the main roads most squarely. `map/banks.ts` dresses the banks.                                                                                                                                                                                                                                                              |
| Hills        | `map/terrain.ts` keeps one grid with the height of the whole map. Downtown, the port, water and the airport stay flat, and no slope is too steep to drive. Everything is drawn on that grid.                                                                                                                                                                                                                                                       |
| Airports     | `map/airplans/` holds five kinds as drawings, from a grass airfield to a big hub. `map/airport.ts` finds a place on the coast; the kind and the size follow the size of the island (row 176). `map/airground.ts` fills it.                                                                                                                                                                                                                         |
| Farmland     | `map/farms.ts` fills the countryside: big open fields, fields with hedges, long strips, fruit, or many small farms (row 175).                                                                                                                                                                                                                                                                                                                      |
| Districts    | `map/districts.ts` groups big blocks of one zone into districts with a name. `map/themes.ts` holds the 20 themes, each with its own buildings and a landmark from `map/landmarks.ts`.                                                                                                                                                                                                                                                              |
| Zone borders | A block along a border can go over to the next zone, so a zone does not end at one straight road (row 175).                                                                                                                                                                                                                                                                                                                                        |
| Soft borders | Where two kinds of ground touch, `draw/fringes.ts` lays each a bit over the other and the shader cuts patches out of it (feedback 354). The map is not changed by it. Wild land runs 70 metres into other wild land, a park 30, a lawn 10. A dirt path has a frayed edge, and its dirt comes along onto tiles and pavement.                                                                                                                        |
| Places       | `map/places.ts` gives existing buildings a job: bank, safehouse, hospital, police, chop shop, respray, store. Jumps stand on straight main roads, farm tracks and the floor of a storm channel.                                                                                                                                                                                                                                                    |
| Road network | `map/network.ts` turns the main roads into points and pieces. `Ways` finds the way over it. Transit and the score use it, and the game can too.                                                                                                                                                                                                                                                                                                    |
| Transit      | `map/transit.ts` lays trams, elevated trains, the metro and buses, with a file for each in `map/transit/`. Trams and trains run from one side of the city through the middle to the other. The metro crosses under everything and goes on to the next island. Buses fill what is left until nearly every street lies near a stop. `map/bends.ts` makes real curves of the corners, `map/lineends.ts` the loops and switches at the ends (row 188). |
| Driving      | `traffic/routes.ts` is the way a vehicle really drives: there, round at the end, and back. `traffic/rides.ts` moves everything along it, slowly up to speed and slowly to a stop, and knows which one you tapped (rows 187 and 191).                                                                                                                                                                                                               |
| Under ground | `draw/underground.ts` draws the metro below the street. Every line lies at its own depth. Only made when someone looks at it: the button "Metro".                                                                                                                                                                                                                                                                                                  |
| Floors       | `map/floors.ts` gives the floors of a place (row 192): outside what hangs over the street there, in the metro its halls and one floor per line. No limit and no fixed list, so a building can bring its own later. The lift on the page (`maker/lift.tsx`) takes the floors above you off, and what lies deeper is darker (row 190).                                                                                                               |
| Stations     | `map/metrostation.ts`, `map/overstation.ts` and `map/tramstop.ts` build every stop after a plan (row 181): floors, stairs, passages, gates, and what stands there. `map/corridors.ts` finds the way of a passage (row 189). The game can walk on them as they are. `draw/stationlooks.ts` holds their colours.                                                                                                                                     |
| Boards       | `map/board.ts` makes the information board of a stop: its lines with all stops, the exits with their street, and where you can change. Tap a stop to see it.                                                                                                                                                                                                                                                                                       |
| Trips        | `map/journey.ts` finds the quickest way from A to B: walk, get on, change, get off, with the time you have for every change (row 193). It asks a `Timetable` when everything leaves: on the page that is `traffic/rides.ts`, the game brings its own. Made for the transit app on the phone in the game (row 182). The button "Trip" tries it.                                                                                                     |
| Score        | `score/` holds the rules of [map.md](map.md) section 11. Each gives a number, what it should be, and the spots where it goes wrong. The page goes past those spots.                                                                                                                                                                                                                                                                                |

### A town in the middle of a land

Part of [the world generation plan](research/world-generation/building.md), number 12. **Nobody gets one in the game yet.** Every city of today ends
at the sea. This one ends at a line where the land goes on, with a ring road just inside of it, and main roads that come out at its gates.

![Three towns from above, at the sea and in a land](mockups/town-in-a-land.webp)

The grass outside is painted in for the pictures. More: [at a gate](mockups/town-in-a-land-gates.webp), and
[what it has without water](mockups/town-in-a-land-places.webp).

`atField(gates)` in `map/fieldedge.ts` gives what it needs in its settings. That is no setting itself, so no panel, link, preset or save knows it.

| The land                            | The town                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- |
| Says where the gates are            | Ends there, 1.5 m off or less. All is counted from the middle of the town, not from its centre    |
| Keeps to `GATE_RULES`               | Has a main road at every gate, sometimes of another class. The map maker does not check the rules |
| Lies level at the edge: height 0    | Is level there too, also with hills all over it                                                   |
| Answers for all outside of the line | Has nothing there. `Coast.shore` is that line, and every point of it is of the kind `FIELD_EDGE`  |

Measured in 360 towns of 1.5 to 5.5 km, 240 of them with the worst gates that the rules allow. With downtown as far to one side as it goes a
gate is up to 2 m off, and with gates at the very limits of the rules, or the roughest edge, up to 4.3 m. Downtown goes less far when two gates would be nearly in line from there. **Leave the bends of the roads at 90 m, as they
are:** at 250 m the map folds, and the ring road comes up to the line.

- **Without water it has other things.** For themes and names `map/inland.ts` says which:
  - **A safehouse gives what lies around it.** One at the water has a jetty, a water door and a place for your boat, and one in a street has none
    of those and is never the Boathouse. On an island all of them lie at the water (rows 109 and 135). Without a sea they lie anywhere, so once
    such a town has a river, one that happens to lie at it gets its water side by itself. `choosePlaces` asks it for each house.
  - A bank stands near every gate, as near every bridge, as long as there are banks left.
  - Four themes do not come up, two of them for their lighthouse. Names lose the words of the water: "Old waterfront" is "Old
    town" there, and "Industry and port" is "Industry".
- **Not done yet:** outside the line the game still says and draws sea, with boats. Traffic does not use the last 45 to 70 m from the ring road
  to a gate: that is only asphalt (`layGateRoads`). A bridge joins two road networks already, so look there first. **Before traffic drives
  there:** where the edge runs askew past a gate, a corner of that asphalt lies up to 9 m outside the line. `fillBays` lifts the edge beside such a
  gate, and the last pull in `withRoom` brings it back at a slant.
- **It cannot be a level file.** `packLevel` says so. A land makes the same town again from its seed.
- **An airport** lies at the edge as along a coast, 330 m or more from every gate before the map is bent, and never with its runway in the sea. Behind it the ring road has no
  traffic, as the coast road of today.
- **A river and a railway are off,** because today both end at the sea. Each becomes a gate of its own kind in `map/towngate.ts`. The edge runs
  through every gate already, and the map is not bent around it.
  - A river needs two gates, where it comes in and goes out, with its width, its depth and the road on its banks. `routesFor` has to draw from
    gate to gate instead of to the sea, and the ring road crosses it twice: `cutAlong` makes such bridges for other roads.
  - A railway needs two gates with their depth. `planRailway` only joins two islands now, and `railsIn` ends halfway over the sea.

### Keep it quick: look nearby, not everywhere

A wild island of 12 km once took 82 seconds, because every plant measured its distance to every path. It takes 1.2 now, and the map is the
same. Whoever writes something that is asked thousands of times uses one of these:

| You ask                                   | Use                                                                                                              |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Does this spot lie inside a shape?        | `holder(shape)` once, and ask what it gives you. `holds` goes along every side, each time                        |
| Is there something within so many metres? | A grid: `Kept` in `map/nature.ts` for lines and rounds, `Taken` in `map/taken.ts` for small rounds               |
| Which point of this line is close to me?  | `NearLine` in `map/nearline.ts`. It takes big steps while you are far away                                       |
| Which of these tries is the best one?     | Stop a try as soon as it is worse than the best: `limit` in `map/rivers.ts` and `map/golfplan.ts`                |
| How far can the bends move this spot?     | `mostBent` in `map/terrain.ts`. Something new that bends the map has to be added there, or hills lose their edge |
| How far is it over the sea?               | One `Sea` for all ferries of a city (`map/landings.ts`). Let it go after that: it is big                         |

- **A skip may never change the map.** So it needs a limit that always holds, and not one that holds for the cities you tried.
- **`map/work.test.ts` counts the steps** of three worlds, by file, and is red when a file does a quarter more, and 200,000 steps on top of
  that. It says what to do then.
- **To see whether maps are still the same:** `node scripts/refactor/same-cities.mjs --base <checkout of develop>` compares every field of 146
  worlds and their harbours, with wild islands of 8 and 12 km. No settings but those, so think about the rest yourself. What works in the yards
  is not in there: `traffic/worksmade.test.ts` looks at that.
- **To measure:** the same with `--time 4`. It takes the default city, or another one with `--only "wild island of 12"`.

### What moves and lives (chunk 3)

| Topic           | How                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Driving         | `drive/car.ts` is one model for every car: grip per axle, weight, a trailer that can swing out. `drive/vehicles/drives.ts` gives each vehicle its own way of driving (rows 195 to 199).                                                                                                                                                                                                                         |
| Traffic         | `traffic/flow.ts` works out cars only within 90 m of what you see. Which car stands on which stretch follows from the seed: `traffic/filling.ts`. Lights and turns are in `traffic/junctions.ts`. Far trams and buses only follow their timetable, and `traffic/boarding.ts` lets them drive for real when they come near. `traffic/sending.ts` has the cars with a way of their own, such as one with a siren. |
| People          | `people/folk.ts` lists 41 kinds, `traffic/people.ts` lets them walk and cross, and `traffic/hurting.ts` lets them jump aside, run away, fight and fly. How many there are follows from the zone and the hour: `traffic/belonging.ts`. `traffic/rescue.ts` sends an ambulance to who is badly hurt, and `play/riders.ts` says who sits in a car.                                                                 |
| Tractors, boats | `traffic/rounds.ts`: each goes round the same way for ever. Where one is follows from the clock alone, so those you do not see cost nothing.                                                                                                                                                                                                                                                                    |
| Playing         | `play/world.ts`: walk, get in, drive, crash, explode, walk into a shop, buy. The button "Play" tries it.                                                                                                                                                                                                                                                                                                        |
| Day and night   | `sky/day.ts`: nineteen moments with a smooth curve through them. Shadows turn and get longer with the sun, lamps come on one by one. A day takes 24 minutes, or stands still.                                                                                                                                                                                                                                   |
| Weather         | `sky/weather.ts`: nine kinds, from the seed and the clock. Wet and white ground, puddles and fog are in the shaders (`draw/skyshaders.ts`). Rain points to one spot, because you look straight down.                                                                                                                                                                                                            |
| Shops           | `shops/units.ts` picks up to eight open shops per building. `shops/layout.ts` furnishes one when you come near: first the way from the door to the till and the back, then the things beside it.                                                                                                                                                                                                                |
| Kinds of shops  | `shops/kinds/` holds the 38 basic ones by sector, and `shops/kinds.ts` the list of all. The others say only what is different from a basic one: `chains.ts`, `family.ts` (names from `names.ts`), `special.ts` and more. `belt.ts` lays the belt of a sushi train.                                                                                                                                              |
| Malls           | `map/malls.ts` chooses the blocks and puts the building down. `shops/mall.ts` makes each floor one big room with ordinary shops in it, so walking, people and paying work as in any shop.                                                                                                                                                                                                                       |
| Food carts      | `shops/carts.ts` finds their places from the map, block by block when you come near. `draw/carts.ts` lays the food on the roof, so you know it from above.                                                                                                                                                                                                                                                      |
| Going by train  | `features/transit/rules.ts`: the board of a stop, platforms, getting on and off. Where everything is comes from `traffic/rides.ts`.                                                                                                                                                                                                                                                                             |
| Mess            | `play/mess.ts`: blood, trails, burning wreckage and who is on fire. Only to look at.                                                                                                                                                                                                                                                                                                                            |
| Two levels      | `traffic/decks.ts` knows every bridge, so you can be on it or under it.                                                                                                                                                                                                                                                                                                                                         |
| Walking in      | The building fades in a quarter of a second, the street goes to 45% light, and the room lies on the same spot in the same world. No loading.                                                                                                                                                                                                                                                                    |
| Signs           | `draw/signs.ts` has all words on one sheet. They lie on awnings and roofs, because from straight above you hardly see a wall. `draw/roofsigns.ts` says which building has which neon.                                                                                                                                                                                                                           |
| Buildings page  | The button "Buildings" goes past every design of the map, also from the inside.                                                                                                                                                                                                                                                                                                                                 |

## Presets that follow a GTA map

They take the layout from [map-study.md](map-study.md): how many landmasses, how
wide the water, which road pattern, how the land is shared out. The names and
places are our own (row 170).

| Preset                  | Like                | What it takes from it                                        |
| ----------------------- | ------------------- | ------------------------------------------------------------ |
| Three river banks       | GTA 1, Liberty City | Three slanted banks along narrow water, strict grid          |
| Steep bay               | GTA 1, San Andreas  | One city on a bay, grid, cliffs, harbour in the south        |
| Neon strip              | GTA 1, Vice City    | A beach strip in the east, mainland in the west              |
| Smoke and river         | GTA London 1969     | Two halves with a river and many bridges, crooked streets    |
| Ring district           | GTA 2, Downtown     | One dense district inside a ring road                        |
| Quiet district          | GTA 2, Residential  | Homes, big parks, curved streets                             |
| Works district          | GTA 2, Industrial   | Nearly all industry, harbour along half of the coast         |
| Three in a row          | GTA III             | Three islands in a row, wide water, cliffs, hardly any beach |
| Twin shores             | GTA Vice City       | Two long islands north to south, small ones between them     |
| Three cities, one state | GTA San Andreas     | Three cities with farmland between them, narrow water        |
| Four boroughs           | GTA IV              | Four islands with a strict grid, much harbour                |
| Three boroughs          | GTA Chinatown Wars  | The same city without its western island                     |
| City and county         | GTA V               | One very big island: a city, and much more empty land        |
| Keys and marsh          | GTA VI              | Long coast, marsh, a chain of small islands                  |

## Chunks

| #   | Chunk             | What is in it                                                                                                                                                                                                                                                                                           | State               |
| --- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| 1   | A city end to end | The page, link, presets, any number of islands, coast with a harbour bay, bridges, zones, 4 main road plans, streets, blocks, alleys, hidden courts, 3 kinds of park, lots, one building per zone, lamps, hydrants, bins, benches, trees, parked cars, standing people, light over the day, speed test  | Built               |
| 1b  | Variety           | 35 building designs, 6 kinds of bridge, beaches, harbours, back alleys, gardens, uses for open lots, crops, and the command line tool                                                                                                                                                                   | Built               |
| 1c  | Shores and shops  | A natural coast in seven kinds, real harbours, funfair piers, marinas, islets, shop terraces, life on roofs, sports parks with one plan, 24 presets of which 14 follow a GTA map, three more CLI commands                                                                                               | Built               |
| 2   | The full recipe   | The rest of map.md: the 2 other road plans, river, storm channel, hills with height, five kinds of airport, farmland, transit with a metro you can look into, jumps, banking spots, safehouses, landmarks, 20 district themes. The map score, with weak spots shown on the map                          | Built               |
| 3   | Life and art      | Cars that drive, people that walk, boats, buses and trams that wait for each other and for the rest of the traffic instead of driving through it (row 185), more buildings per zone, a page to look at one building up close, walk or drive around yourself, day and night, weather, shops to walk into | First version built |
| 3b  | Railway           | [A real railway](railway.md) between the main island and a neighbour, in a cutting and over a low bridge: small stops, and one main station with many tracks (row 183). The tunnel under them comes later                                                                                               | First version built |
| 4   | Into the game     | Save a map as a level file that never changes, the game loads it, walls and roads the game can use, speed work for phones                                                                                                                                                                               | First version built |

## Ideas (proposed)

In chunk 1 already, to be confirmed by the owner: Surprise me with locks, a
reroll per step, regenerate while changing, undo with the browser's back button,
own presets, a speed test, a QR code, zone colours.

| Idea               | What it does                                                         | Chunk |
| ------------------ | -------------------------------------------------------------------- | ----- |
| Colour layers      | Road types, spots far from a road, drive time from a point           | later |
| Compare            | Two maps side by side, moving together                               | later |
| Stress buttons     | Everything times 10 or times 100                                     | later |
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
- Cliffs only look high from the sea side.
- No spits or gardens with a jetty yet.
- Transit has no depots, and trams and elevated trains stay on their island. The
  metro, buses and [the railway](railway.md) go to the next one.
- Nothing of chunk 3 is measured on a phone yet. Traffic takes about 0.2 ms a step
  on a fast desktop.
- Boats at a pier can be stolen (see [boats.md](boats.md)), those that sail their round cannot. Nobody drives in the harbour or
  on the airport.
- In a shop you can only buy. Food, medicine and a vest work
  ([weapons and health](weapons.md)), guns do nothing yet. No holding up. Only
  malls have upper floors.
- Where two wide roads fork at a small angle their lanes lie over each other. Cars
  that meet there squeeze past each other. Round the busiest junction that is about
  0.6% of all moments a car is looked at.
- An ambulance needs a road within 80 m. Without one, or when it cannot get there
  in time, somebody gets up by themselves after almost two minutes.
- `play/height.ts` lets you and loose cars stand, fall and land. The traffic itself
  always stays at street level: nobody else drives through a storm drain.
- `traffic/fences.ts` turns the fence strips of the map into seven kinds of fence. Where
  they stand follows decision 269, and a fence round a whole plot has a gate
  (`map/ringfence.ts`). Other people walk through fences.
- The banks of a river look lower, but you climb out of the water at street level.
- Under the ground the other people stand still, and a train that hits you leaves
  no blood.
- A floor of a mall takes about 10 ms to furnish on a fast desktop, once, when you
  come near. On a phone that can be a short hiccup.
- Cars cannot drive through a shop front. Street things such as tables and
  parasols outside a shop are not solid.
- The names of the shops were only searched on the web, not checked as trademarks.
- Snow is never part of changing weather, because there are palm trees.
- No lifts in the stations (row 181 says later), and no elevated station with a
  house beside it: that needs a lot of its own.
- About two in three elevated line ends have no room for a loop. The train changes
  track there, as trams do.
- The score does not measure three things of section 11 yet: chase loops, dead
  ends and alleys that are open at both ends. No island has a special of its own.
- The preset names are ours, but the land shares come from estimates in the map
  study, so they are close to each game and not measured copies.
- Speed tests on one iPhone: 59 fps on average, 23 fps in the slowest 1% and a
  longest frame of 90 ms (2026-12-23, map A7Y9W6), and 58, 18 and 132 ms a day
  later with more in the city (map WR25MU). After the hiccups were found and fixed
  it is 60, 34 and 49 ms on that same map: see
  [into the game](into-the-game.md#the-second-round-after-a-real-phone).
  No Android phone and no older phone measured.
