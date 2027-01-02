# Faster world generation, and a much bigger world

Study for the game, 2027-01-02, before the jungle continent of 15 km and the continents after it. **When it was written, nothing was built.**
The page with a map you can zoom is in [`page/`](page/), published with `pa` as page `cpx0p6ez`.

**In two rounds, both on 2027-01-02.** The second one came after the owner asked for more options, for large islands and not just many, and
for streaming over the network. It changed sections 4, 5, 7 and 8, and added 11. All options have a vote on the page:
`pa data cpx0p6ez list --json`.

**The third round, the same day:** the owner voted. 27 times yes, 8 times maybe, never no. The twelve that we would do first all got a yes.
They are worked out in section 12 and on a page of their own, in [`plan/`](plan/), published as `2g7qta8n`. The others are issues on GitHub
with the label "World gen improvements", 726 to 747.

**The owner said go the same day.** Who builds a task reads [building.md](building.md) first: the rules, a checklist and who has which files.

**Marks.** T = measured for this study. C = read in the code. V = read in the source itself. S = only seen in a search summary or in
notes of somebody else. I = our own idea or sum.

## Summary

1. **The map maker is stable, and quick enough for the city of today.** 88 worlds, no failures. A normal city takes 1.6 s in a browser.
2. **Wild land is the trap.** The nature island takes 71 s at 12 km, the most the setting allows. At 15 km the jungle would be worse. The
   cause is a few slow lookups. Repaired in a copy it takes 1.6 s, and the map is **the same to the last byte**.
3. **Much of the waiting is not making the map.** Every map starts a cold worker, and the page itself stands still for 2 s per city, 0.8 s
   of that in one go.
4. **A land of 15 km cannot be stored whole.** 25 million plants would take about 515 MB. So it has to be made in pieces, near who looks.
5. **That works, and the order never matters.** In a try-out an island of 200 km is on the screen in under 0.2 s, and details come as you
   zoom in.
6. **A large island takes hardly longer than a small one:** 6 to 10 ms to plan, from 10 to 350 km. The limit is how long you want to drive.
7. **The network is no limit.** The land is never sent, and what is close to a player is streamed already. Only the list of what changed has
   to go piece by piece.
8. **Advice: first repair (way A), then pieces for every new land (way C).** The city stays as it is, with the same map codes.

## 1. How it works today

`map/generate.ts` makes the world in one go: all coasts, bridges and hills first, then island after island, streets before buildings (C).

- **It already hands out parts.** The map maker shows the coast first, then each island. But always in full detail, also from far away.
- **Small things are not stored already.** Lamps, hydrants and most trees follow from the seed for each patch of 125 m, when you look
  (`map/things.ts`). That is the same idea as way C. What the nature island plants itself is stored, as spots.
- **A finished city can be a file** (`level/`), and a device keeps the last 8 (`room/levels.ts`). They are only opened for a city of an
  older map maker. For all others the city is made again.
- **One device makes the same city more than once:** for the small map in the lobby, for the host, for the page that draws it, and once
  more for the file.

## 2. What it costs

AMD Ryzen 9 5950X, Node 26.11.1, bundled with esbuild, on four fixed cores, the quickest of 2 to 5 runs after one to warm up (T). Other
threads were at work on the machine, so a difference below 10% says nothing.

| World                             | Make it  | Harbours, after it | Buildings | In memory |
| --------------------------------- | -------- | ------------------ | --------- | --------- |
| Dusk City, the default            | 0.96 s   | 0.72 s             | 5,257     | 7 MB      |
| Main island 10 km                 | 1.6 s    | 0.58 s             | 12,687    | 13 MB     |
| Main island 20 km                 | 5.7 s    | 1.3 s              | 48,897    | 39 MB     |
| 12 islands                        | 2.6 s    | 2.0 s              | 17,503    | 23 MB     |
| 48 islands                        | 8.0 s    | **13.6 s**         | 64,799    | 78 MB     |
| Dusk City, nature island of 4 km  | 1.7 s    | 0.55 s             | 5,263     | 9 MB      |
| Dusk City, nature island of 8 km  | 6.0 s    | 0.67 s             | 5,251     | 15 MB     |
| Dusk City, nature island of 12 km | **71 s** | 0.69 s             | 5,251     | 26 MB     |

- **Cities grow about as fast as their land.** That is fine. Wild land and harbours do not.
- **The very first map in a program takes twice as long,** 1.9 s in place of 0.96: JavaScript still has to warm up.

### Where Dusk City spends its time

Part of all the time in `makeCity`, from a profile (T):

| Part                                | Share | What stands out                                         |
| ----------------------------------- | ----- | ------------------------------------------------------- |
| Lots and buildings                  | 30%   | Spread over many small things                           |
| Streets, districts, trams and metro | 22%   | Transit is half of it                                   |
| The rich island                     | 20%   | More than half is trying out where the golf course fits |
| Coasts, bridges, hills, railway     | 19%   | The way of the railway is a third                       |
| The nature island                   | 6%    | At 1.4 km. At 8 km it is over two thirds of the time    |

### What somebody waits for in a browser

Chrome, the same computer, the default city (T):

| What                                          | Time         |
| --------------------------------------------- | ------------ |
| Made in a new worker, as now                  | 1.56 s       |
| Made in a worker that made a few before       | 0.86 s       |
| The coast is there: new worker, kept worker   | 0.35, 0.15 s |
| From click until all of it is drawn           | 2.8 s        |
| The page stands still meanwhile, all added up | 2.0 s        |
| The longest standstill, at the end            | 0.83 s       |
| The same two for 12 islands                   | 5.1, 2.7 s   |
| The same city opened from its file of 2.9 MB  | 0.06 s       |

The standstill at the end, each part by itself: harbours and ferries 0.49 s, traffic 0.27, the index for drawing 0.10, trams and trains
0.06. `CityView.add` does all of that on the page.

**In a real game it takes longer.** These times are from the map maker. After Start, the page waits about 4 s for the host before it begins. One
game makes the same city four times: lobby, host, page, and for the file (T, by the [runtime research](#after-the-runtime-research)).

**Not measured on a phone.** It will be a good deal slower there.

### Is it stable?

- **60 seeds and 28 presets, harbours too: no failures** (T). The middle seed took 1.6 s, one in ten over 2.2, the slowest 2.5. Four ran
  side by side, so they are slower than in the table above.
- **Nobody guards the time.** That is how 71 s could stay hidden: the tests go up to 3 km, the end of the slider.
- **One bad part stops everything.** If one island throws, there is no world.

## 3. Way A: repair what is slow

The map stays the same, to the last byte. So no map code, link or save changes.

| Repair                                                                                      | Effect                                      | Mark |
| ------------------------------------------------------------------------------------------- | ------------------------------------------- | ---- |
| `nature.ts`: for each plant it looks at every piece of every path. Put those on a grid      | 12 km: 71 s to 1.6. 8 km: 6.0 to 1.2        | T    |
| `holds` looks at every side of a coast. `holder` in `poly.ts` gives the same answer quicker | In the line above, and in the line below    | T    |
| `landings.ts`: the map of the sea is made again for every ferry. Make it once               | Harbours of Dusk City: 0.72 s to 0.44       | T    |
| `landings.ts`: it measures the whole sea from every landing. Only look between two lands    | 48 islands: most of 13.6 s                  | I    |
| `golfplan.ts`: remember the score, and stop as soon as a try is worse. The same course      | 297 ms to 74                                | T    |
| Keep the worker, in place of a new one for every map                                        | 1.56 s to 0.86                              | T    |
| Open the kept file when the settings and the version are the same                           | 1.56 s to 0.06                              | T    |
| Harbours, traffic and the index in the worker, and hand over the result                     | The longest standstill, 0.83 s, mostly gone | I    |

- **Checked:** of 14 seeds, nature islands of 4, 8 and 12 km and a world of 12 islands, every number of the finished city came out the
  same as from the real map maker, harbours included.
- **Our own four repairs hardly help Dusk City itself:** 0.96 to 0.92 s. The runtime research found more of them, and with those it is made a
  fifth faster: see [section 12](#after-the-runtime-research).
- **Mind this:** `quays.ts` remembers by the city object what it built. That does not go along from a worker to the page, so it has to
  be handed over in so many words.
- The repaired copy is no part of the project. It was four files: `nature.ts`, `taken.ts`, `landings.ts` and `quays/coastline.ts`.

## 4. Way B: share the work

A few workers each make whole islands. An island only needs the coasts, so it can be done in any order. The map code stayed the same (T).

| Workers that stay | Dusk City | 12 islands |
| ----------------- | --------- | ---------- |
| 1                 | 0.80 s    | 2.0 s      |
| 2                 | 0.52 s    | 1.6 s      |
| 4                 | 0.57 s    | 1.5 s      |

- **Less than we hoped.** Each worker first works out all coasts again, and the biggest island decides when it is done.
- **New workers gain less,** because each of them starts cold.
- On a phone every worker also takes memory and heat.
- **It fits way C much better.** There each piece only needs its plan. With 240 real pieces of the try-out, in Chrome (T): 9.3 ms for a
  piece with one worker, 4.6 with two, 2.3 with four and 1.5 with six. That is as good as it can get.

## 5. Way C: rough first, details when you look

The idea of the owner. It is also what street maps on the web and most big worlds in games do.

| Layer    | What is in it                                      | Made                        | Try-out (T)                             |
| -------- | -------------------------------------------------- | --------------------------- | --------------------------------------- |
| 1. Atlas | Which land lies where, its theme and size          | Always there                | Only dice: squares in squares           |
| 2. Plan  | Coast, mountains, rivers, lakes, towns and roads   | When it comes into view     | 6 to 10 ms, and 0.6 MB for the biggest  |
| 3. Piece | The ground of a square, as sharp as you look at it | When it is on the screen    | 4 to 11 ms for land, 0.06 for empty sea |
| Plants   | What stands there, big ones first                  | Close by only, never stored | 2,200 on a patch of 128 m in 0.15 ms    |

The try-out has simple colours and no gangs, guards or shops, so the real one will take longer. It shows that the shape works.

### Large islands, not just many

- **Every land has the same number of spots in its plan,** 176 by 176. On a large one they lie further apart. What lies between them comes
  from the layers below, when somebody looks. So size costs next to nothing.
- **The atlas is made of squares in squares,** from 524 km down to 16. Dice say whether a square is a land, sea, or falls apart in four. So
  there are lands of every size, and they can never lie over each other.
- **Rain makes the rivers.** Water fills the land from the sea up, the lowest spot first, so each spot knows its way down. Then rain runs
  along those ways. That gives rivers that grow towards the sea, and lakes where the water had to rise. Towns look for a river or the coast,
  and roads grow out of all towns at once.

| Square | Middle land | Biggest | Towns | Plan (T) |
| ------ | ----------- | ------- | ----- | -------- |
| 16 km  | 10 km       | 14 km   | 1     | 5.6 ms   |
| 33 km  | 20 km       | 27 km   | 2     | 6.5 ms   |
| 66 km  | 36 km       | 53 km   | 2     | 6.8 ms   |
| 131 km | 84 km       | 115 km  | 7     | 8.0 ms   |
| 262 km | 176 km      | 217 km  | 13    | 8.1 ms   |
| 524 km | 346 km      | 474 km  | 20    | 9.4 ms   |

**A town on a large island can be made by our own map maker.** It needs about a second in a worker. When it begins at 5 km, somebody in the
fastest car is there after almost two minutes (I). For that the map maker has to learn to make a city without a coast round it.

**Four rules keep it stable:**

1. **A piece follows from the seed and its place alone.** Never from what was made before it. Tried: 300 pieces with their plants in another
   order, with an empty memory every 30, and none was different (T).
2. **A piece may look at the layer before it, never at a neighbour that is half done.** What hangs over an edge is worked out on both sides.
3. **Big things are planned, small things are thrown.** A river or a plantation is in the plan, because a piece cannot invent half a river.
4. **Everything has a most.** So many tries for a piece, and after that it takes a simple answer, never none. Count tries and not seconds,
   or a slow phone gets another world.

**What the map maker gets:** it opens with the rough world at once, and sharpens what you look at. Moving a slider only makes again what
you see. `draw/squares.ts` does this already for the small map: squares, eight levels, and a rough one until the sharp one is there.

**What the game gets:** pieces round every player are kept, and the ones far behind go away. What players changed is kept apart, by
piece. The host makes the pieces round all players, but without pictures.

### Why not the city too?

Its buildings share one row of dice for each island (`lots/works.ts`), so house 500 depends on the 499 before it. Making it in pieces
gives other cities for every seed, and breaks old links. It is no big win either: it is done in about a second. A next city could get dice
for every block from the start.

## 6. What other games do

| Game or tool      | What it does                                                                                                                                                            | What we take                                            | Mark |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---- |
| Minecraft         | Each piece goes through 12 steps. Where big structures begin is known up to 8 pieces away, before there is any ground. Reading further away crashes                     | Plan big before small, with a fixed reach               | V 1  |
| Factorio          | The preview was slow from far away, because it always made full pieces. The plan: work at any scale, and only do the first step. Shores are then "off by a tile or two" | The map maker. Small differences from far away are fine | V 2  |
| LayerProcGen      | Layers of pieces, of any size. What a layer reads and what it makes are kept strictly apart. The end is that of whole numbers of 32 bits                                | The rules of section 5                                  | V 3  |
| Cubiomes          | Shows the map of a Minecraft world at 1:4 up to 1:256 without making the world. Now and then a building is not really there                                             | A rough layer that stands on its own                    | V 4  |
| Noise, Red Blob   | Any spot by itself is good for worlds without an end. But it cannot make a river from a mountain to the sea                                                             | Why there is a plan layer                               | V 5  |
| Horizon Zero Dawn | Plants are placed round the player while you play, out of maps that say how full it is                                                                                  | The jungle floor                                        | S 6  |
| No Man's Sky      | The world is made round you, in regions that get rougher with distance: six levels                                                                                      | Many lands                                              | S 7  |

## 7. How big can it get?

**What limits it is the drive, not the computer.** A day takes 15 minutes. Straight on, at the top speeds in `drive/vehicles/drives.ts`:

| Across | Running, 7 m/s | Sedan, 30 m/s | Fastest car, 46 m/s |
| ------ | -------------- | ------------- | ------------------- |
| 10 km  | 24 min         | 6 min         | 4 min               |
| 15 km  | 36 min         | 8 min         | 5 min               |
| 50 km  | 2 h            | 28 min        | 18 min              |
| 100 km | 4 h            | 56 min        | 36 min              |
| 200 km | 8 h            | 1 h 51 min    | 1 h 12 min          |

- **All of today is 10.3 by 10 km,** sea included (T).
- **The first large island we propose: 50 km.** Five times as wide as all of today. Beyond that it needs motorways, trains and fast planes.
- **To compare, from lists that do not agree with each other (S 8):** GTA V 80 to 130 km², The Crew about 5,000 km² and 40 to 45 minutes to
  cross, Daggerfall over 160,000 km². A round island of 50 km is about 2,000 km², one of 200 km about 31,000.

### The network

The first round said that the network stops at 100 km. **That was wrong.** `FAR` in `room/wire/checks.ts` and `room/saved.ts` is a check:
a page that says it is further away is not believed. It is one number in two files.

- **The land is never sent.** Each device makes it from the same settings, and the map code says whether it is the same one (C).
- **What is close is streamed already** (C). One message for each player, 15 a second, at most 2.8 KB. In it lies the spot of the player in
  centimetres, in 32 bits: good for 21,000 km. All else is counted from there, in 2 cm, up to 655 m away.
- **Spread out costs less.** Eight players in cars: 1.7 Mbit/s together, 0.7 spread over the island
  ([into the game](../../into-the-game.md)).
- **What changed is not streamed by place yet** (C). Everything that is broken or taken is one list for the whole city, and whoever joins
  gets all of it. Cut paths make that long. So: one list for each patch, sent when somebody comes near. As a little map of cut or not cut
  for every 2 m, a patch of 128 m is half a KB (I).
- **A save has room for 48 KB** (C). So what has to last must be little. How to keep a cut path is in section 12.
- **The host makes the land round every player,** without the pictures. What that costs with friends far apart is not known.

### What else breaks

| What breaks                                       | When                                                                                                                 | What fixes it                               | Mark |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---- |
| Memory of a phone                                 | An iPhone sometimes gave up at 250 km² (`level/weight.ts`). Dusk City is about 40, a round jungle of 15 km about 175 | Pieces that go away again                   | C, I |
| Harbours and ferries                              | 13.6 s with 48 islands                                                                                               | Search between two lands, not the whole sea | T    |
| One height map for the whole world (`terrain.ts`) | 69 MB for 100 x 100 km at 24 m                                                                                       | A height map for each land                  | I    |
| `FAR`, in two files                               | A spot over 100 km from the middle is not believed                                                                   | Another number, or count from each land     | C    |
| Numbers of 32 bits, on the graphics card too      | Steps of 1 mm at 15 km, 8 mm at 100 km, 6 cm from 524 km. Then things shake                                          | The same: count from the middle of the land | I    |
| Code that walks over all islands                  | 59 places outside `map/`, `level/` and `score/`                                                                      | Ask only for what is near                   | C    |

Really without an end is possible in the atlas. But somebody also has to fill it: a new theme is design work, not generator work.

## 8. Rust, the graphics card and a server

The same sum three times, in Chrome: ten layers of noise on 128 by 128 spots, the heart of every piece (T).

| Made with                             | One piece | The same numbers?                            |
| ------------------------------------- | --------- | -------------------------------------------- |
| JavaScript                            | 1.4 ms    |                                              |
| Rust, as WebAssembly                  | 1.7 ms    | Yes, to the last bit                         |
| The graphics card, and then read back | 0.017 ms  | No: up to 0.0000001 off. Nobody can see that |

- **Rust: not for this.** It was not faster, and the map maker has 35,000 lines. Nobody tuned this Rust by hand, and other work can turn out
  differently, such as physics. It does help if the server becomes Rust one day: the numbers are the same.
- **The graphics card: for how it looks.** From above and far away it can paint the land. What you bump into has to be the same for everybody,
  so that stays in the normal code.
- **Made on a server and sent: no.** The upload at home is the limit already, and playing without a server would stop.

## 9. The steps

| #   | Step                 | What                                                                                                                                                                 | Done when                                                                               |
| --- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 1   | Repair               | The first four rows of section 3. And a test that fails when a big world takes too long                                                                              | All pins of `map.json` are the same. 12 km of nature is made in under 2 s               |
| 2   | Stop waiting         | Keep the worker, open the kept file, and move the last work off the page                                                                                             | The page never stands still for more than 50 ms                                         |
| 3   | Each land on its own | One contract for every land: a plan, a piece, and a picture at any scale. The islands of today are the first one, as they are. Own height map, own seed, own version | Adding a land changes no byte of the city. A land that fails leaves the others standing |
| 4   | The jungle in pieces | First 500 x 500 m with the machete, as in the jungle design. Then 15 km. The map maker uses the same pieces                                                          | Any order gives the same jungle. Measured on a phone                                    |
| 5   | A large island       | 50 km, with towns that our own map maker makes when somebody comes near                                                                                              | Nobody waits at the edge of a town, also not in the fastest car                         |
| 6   | The atlas            | Many lands of every size from one seed                                                                                                                               | A world of 36 lands opens as quickly as one of two                                      |

- **After the refactor.** While that runs, no features are built, and this touches files that it moves.
- **Steps 1 and 2 are small** and help every player at once. They can go before the jungle.
- **Step 3 is the one to do carefully,** because much code knows the list of islands. It asks for the owner's yes.
- **An own version for each land** means that a change to the jungle does not make every saved city old. Today there is one number for
  everything: `GENERATOR_VERSION`.

## 10. What is not known yet

- **How a phone does.** The page shows the times of the device that you open it on.
- **How pieces work with the rest of the game:** traffic, police, saves, and two players far apart.
- **What the real jungle costs to draw.** Its first try-out had 3.1 million triangles for 36 m. That is a question of drawing, not of making.
- **How a shore looks when it sharpens in front of you.** In the try-out you see it now and then.
- **Whether a large island is fun.** Making it is the small part, and filling it is the work.

## 11. All options

They stand on the page, each with what it does, what came out, what we think of it, and a vote. The list is
[`page/options.js`](page/options.js): 35 of them in four groups. Not in the sections above:

- **The lobby already makes the whole city for its small map,** and throws it away (C). Kept, Start would be almost instant.
- **The first island first.** In Dusk City that one is done after 0.4 of 1 s (T).
- **Presets as finished files** that come with the game: 0.06 s to open, about 3 MB each.
- **Pieces ahead of who drives, and mist, leaves and rain** to hide what is not there yet.
- **Villages, camps and wrecks made by hand,** and put down by dice.
- **Regions with their own gang, cars, weather and police.** A map that fills in. A world that grows with the quota. A round world without an
  edge. A world below the ground.
- **A rough net:** slow questions on every eighth spot only. It gave 10 to 15% in the try-out (T), so it is not worth much.
- **A separate world that loads when you take a plane:** no limit at all, but the owner wants one world without a loading screen.

## 12. The first twelve, worked out

What each one does, when it is done and what can go wrong is on the page: [`plan/steps.js`](plan/steps.js).

**Not all in one go: there are four rounds.** What is in one round can be done side by side.

| Round | Number and name                      | Waits for |
| ----- | ------------------------------------ | --------- |
| 1     | M1 Map version follows the release   | nothing   |
| 1     | 1 Look nearby, not everywhere        | nothing   |
| 1     | 2 Keep the helper                    | nothing   |
| 1     | 6 Count from the middle of each land | nothing   |
| 2     | 3 Open the saved file                | M1        |
| 2     | 5 Take the last work off the page    | 2         |
| 2     | 7 Rough first, details when you look | 6         |
| 3     | 4 Use the city of the lobby          | 2 and 3   |
| 3     | 8 A team of helpers                  | 2 and 7   |
| 3     | 9 Send changes piece by piece        | 7         |
| 3     | 11 Islands of every size             | 7         |
| 4     | 10 Friends far apart                 | 9         |
| 4     | 12 Real cities inside a large island | 8 and 11  |
| last  | 13 Lists the fast way, by a program  | all       |

- **M1 comes from the refactor plan,** where the owner decided it for afterwards. Number 3 is not safe without it.
- **Two pairs change the same files,** so one is merged before the other begins: 3 and 5 (`room/Board.tsx`, `room/cityworker.ts`), and 5 and 6
  (`draw/view.ts` and the files beside it).
- **The biggest unknown of number 12 is tested:** the city maker can end a town at a field, 15 of 15 times. See
  `games/crime-or-die/try-field/README.md` in the branch `t3/world-gen-12-field-test`. So two small parts of 12 can begin after 1.

### Our own guesses, tested

Chrome or Node on the same computer (T). This changes some numbers of the sections above.

| Guess                                               | What came out                                                                                                                        |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| The city of the lobby saves most of the wait        | A third. Opening its file takes 0.09 s in a new worker, and then the page still works for 1.2 to 1.7 s: 2.8 s becomes about 1.8      |
| The last work in a worker takes the 0.8 s hang away | More than that. All lists for the graphics card, 30 MB in 1,341 pieces, can be made there. The page needs 8 to 18 ms to pass them on |
| A town on a large island needs a second             | In a worker that stays, 3 km takes 0.10 s, 5.5 km 0.24, 8 km 0.48 and 10 km 0.74, the slowest 1.16                                   |
| A patch of 128 m with cut paths is half a KB        | 113 to 150 bytes, packed. 20 km of path is 8 KB, and 509 as the list of today                                                        |
| Friends far apart: not tested                       | 8 players in the fastest car: 27 patches and 66 ms of work in a second, and never too late                                           |

- **At most two patches at a time.** Otherwise a whole row comes at once, and one step takes up to 106 ms. With the limit it is 8.
- **A cut path is kept as a little map, not as a line.** 20 km as a line is 12 KB, and as packed maps 8.
- **What stays on the page is the traffic,** about 0.27 s. Of that 0.15 to 0.2 s is `isClear` in `traffic/works.ts`, which asks the same about
  cranes and diggers again and again.
- **A kept file is filed under its map code,** and that is only known once the city is made. So it needs a second name: its settings and the
  version. Before that the map version has to follow the release (M1 of the refactor plan), or an old file can open by mistake.
- **Places in JavaScript have 64 bits.** So a player can keep one place in the whole world. Only the lists of a land and the graphics card
  need to count from there (I).
- **Under 1 s from Start to a city on the screen** is a sum of these parts, not a test (I).
- **The land of the try-out is simple,** so the real jungle will cost the host more. No phone was tested.

### After the runtime research

A second research, on its own, looked at how the browser runs the map maker: [Inside the runtime](https://artifact.wijma.cloud/page/q57scs8d),
with 12 tested fixes and 8 ideas. Most of them fit in the twelve above.

| Its points                                                               | Goes into |
| ------------------------------------------------------------------------ | --------- |
| 2 to 11: golf, rivers, plants, ferries, cranes and more, as a patch      | 1         |
| 19 and 20: the map code once, and a guard that counts the work           | 1         |
| 12 and 17: keep the worker, and warm it up in the lobby                  | 2         |
| 13: make the city once for a game                                        | 4         |
| 14, 15 and 18: work off the page, quicker drawing lists, numbers as keys | 5         |
| 16: show the first island sooner                                         | 7         |
| 1: take lists apart by number                                            | 13        |

**What this report had wrong:** that repairs hardly help Dusk City, that a faster golf course changes the map, and that 2.8 s is the whole
wait after Start.

**Number 13 goes last, at the owner's word, and by a program.** `const [dx, dy] = [a, b]` makes the browser walk through a list. The first map
of a fresh process, and the quickest of the next ones, in Node. The map was the same every time (T):

| Version                           | Dusk City, first | Next   | 12 islands, first | Next   |
| --------------------------------- | ---------------- | ------ | ----------------- | ------ |
| Now                               | 2.15 s           | 1.04 s | 2.49 s            | 1.53 s |
| With fixes 2 to 11                | 1.67             | 0.71   | 1.86              | 1.15   |
| And lists and parameters by index | **1.27**         | 0.59   | **1.47**          | 0.95   |
| And the loops by index too        | 1.22             | 0.57   | 1.39              | 0.89   |

- **Leave the loops alone.** They are 644 of the 2,092 places, for 4 to 5%. With `noUncheckedIndexedAccess` every item of such a loop may be
  missing, so each needs a cast.
- **The program of that research is for measuring.** Written back as source, its output for `map/` and `traffic/` has about 650 type errors, and
  the source itself has none (T). Most come from a list in between, and from parameters that lose their type. A program that writes two
  plain lines and keeps the types should avoid most of those. It is not built yet (I).
- **The proof is there already:** `scripts/refactor/same-cities.mjs` compares every field of the cities of two versions.
- **After it, a check** that says so when somebody writes the slow way in those folders.

## How it was measured

Small programs outside the project, in `~/.cache/worldgen-lab` on PopOS. They are bundled with the real source, and run in Node and in
Chrome with the real graphics card. The repaired copy is in there too. That folder can be thrown away at any time.

## Sources

1. https://docs.neoforged.net/docs/worldgen/chunkgeneration/
2. https://www.factorio.com/blog/post/fff-200
3. https://runevision.github.io/LayerProcGen/
4. https://github.com/Cubitect/cubiomes
5. https://www.redblobgames.com/maps/terrain-from-noise/
6. https://gdcvault.com/play/1024700/GPU-Based-Run-Time-Procedural
7. https://www.gdcvault.com/play/1024265/Continuous_World_Generation_in__No_Man_s_Sky_ and notes of somebody who watched it: https://www.jianshu.com/p/ea0fbd7abd6d
8. https://www.dualshockers.com/largest-open-world-video-game-maps/ and https://en.eloutput.com/video-game/lists/bigger-maps/
