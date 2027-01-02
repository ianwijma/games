# Lands beside the city

Status: what a land is, the rules there and the drawing are built (task 6 of [the plan](research/world-generation/plan/steps.js)). **No land
is in a release yet.** A test build has [the jungle](#the-jungle), about 15 km wide, at least 2.5 km east of the city. It also has a test land,
302.4 km east, for who presses a button.

The city is land number one. It is made in one go, counts from the middle of the world, and stays as it is. Every other land is made in
pieces, and **counts from a middle of its own**.

## Why a middle

A place in the game has 64 bits, and the graphics card has 32. Far away those are big steps, so everything shook. Measured on a real
graphics card, on a screen of 1080 lines: somebody walks past one thing, 90 pictures long, 302.4 km from the city.

| How far that thing is from where it should be | Before  | Now |
| --------------------------------------------- | ------- | --- |
| On average                                    | 0.48 px | 0   |
| At most                                       | 1.11 px | 0   |
| Jump from one picture to the next, at most    | 1.37 px | 0   |

"Now" is the same picture, to the last pixel, as on the same land 50.4 km away.

## Where it is

| What                                                | File                                |
| --------------------------------------------------- | ----------------------------------- |
| From where a list counts                            | `map/middle.ts`                     |
| **What a land is:** the three questions, four rules | `map/land.ts`. Read its first lines |
| Which lands this world has, and asking them         | `map/lands.ts`: `landsOf(city)`     |
| What lies there, for who walks, drives and sails    | `play/ground.ts`, `play/sea.ts`     |
| How high the ground is, in the city and outside     | `highAt(city, x, y)`; `view.high`   |
| Drawing it: what is on the screen, and on the card  | `draw/viewlands.ts`                 |
| The same as lists of numbers, without a card        | `draw/landlists.ts`                 |
| What the worker makes of it                         | `draw/landhelp.ts`                  |
| What can grow there, and how big it is              | `map/plants.ts`                     |
| How a plant looks, and the opening over somebody    | `draw/leaves.ts`, `viewleaves.ts`   |
| Taking out of the picture what is cut               | `draw/cutleaves.ts`                 |
| What is cut and gone there, and who hears of it     | `play/paths.ts`, `room/pathnews.ts` |
| The jungle                                          | `map/jungle/`                       |
| The test land                                       | `tools/testland.ts`                 |

**To see it:** in a test build, the cheats on the phone, "Test land, 302 km away". Everybody presses it for their own page, and again after
loading that page: the test land is not in the world from the beginning.

## The jungle

**To see it:** in a test build, the cheats on the phone, "To the jungle". It is in every world there from the beginning, so nobody has to
press anything for the others.

- **Hidden in a release.** `landsOf` in `map/lands.ts` has it behind the literal check of `NEXT_PUBLIC_TEST_TOOLS`, so the bundler leaves all of
  `map/jungle/` out. `scripts/check-test-tools.mjs` looks for its name in every build of the site.
- **It follows from the seed of the city,** and lies further east when the city is wider.
- **The plan is made on a net of 160 by 160 cells** of 105 m: first the coast, then the rivers. Water goes up from the sea, always to the
  lowest cell first, so every cell knows its way down. Then rain runs down those ways, and where a lot of it meets is a river. Half a river is
  58 m wide at most, for boats, and here and there it has a lake. About 700 KB, in less than 0.1 s.
- **Every line of the plan is filed by its cells** (`map/jungle/net.ts`). So whoever asks what lies at a spot looks at a few pieces of a line,
  and it makes no difference how big the land is.
- **The coast is a line, and only that line counts:** for who walks, for the waves and for who draws. The same goes for a river. A test lays
  20,000 spots beside what is drawn: where you see water you swim, to about a metre. At the bank of a lake it can be two.
- **Every plant has a cell of its own in a grid,** and only the dice of that cell say whether it is there. So nothing has to be stored, a part
  never asks what grows beside it, and a big piece has the same trees as the small ones in it. See `map/jungle/planting.ts`.
- **Its pieces have seven levels,** from 128 m to 8 km. The first has all plants, the second no ferns, the third only trees, each as one heap.
  From there on the card paints the crowns: `canopy`, `thicket` and `mire` in `draw/shaders/ground.ts`.
- **High and dense forest:** high trees with room between them, and dense forest along water and in patches. There nobody does more than
  2 m/s: `LIES` in `play/ground.ts`, one number. In forest that stands in dark water it is 3.
- **Regions of about 2.6 km,** so it does not look the same everywhere: high forest, palms, bamboo and giants. `regionAt` in `map/jungle/plan.ts`.
- **Trunks stop people, cars and bullets.** They go in the same list as the trees of the city: `kerbsNear` in `play/nearby.ts`. Bushes do not.
- **No tree of a land burns or goes away:** `stays` in `play/kerb.ts`. It would stop nobody any more and still be in the picture, because a
  piece does not know what is gone. Who changes that gives a tree a key out of its cell in the grid. Now the key has its number in the
  square, and that is another one as soon as something else grows there.
- **The leaves open up 8 metres around everybody on the screen,** at most 8 people. A bush does not: it hides you from others, and only you see
  yourself in it. The opening is cut pixel by pixel in `draw/shaders/leaf.ts`.
- **A crown is some heaps of leaves at different heights,** 16 bytes each. That is why it leans when you walk, and why it is cheap.
- The shader and the picture of the leaves are made when the first forest comes in view. A city has neither.

## Made in the worker

The lands have a worker of their own (`landHelper` in `room/helper.ts`), with the same code as the one that makes cities. It does one thing at a
time: the plan, the look from far away, or one piece as lists for the card. The page only puts them there, two in a picture at most.

- **The page asks, in `draw/viewlands.ts`, and the worker answers, in `draw/landhelp.ts`.** Two questions at once at most: what is closest to the
  camera can be another piece a moment later.
- **It asks ahead.** From 1,500 m before a land its plan and its rough look, and the pieces that the camera reaches within 120 pictures.
- **Both make the same,** because a land follows from its name, its seed and its place. So whoever walks there asks the plan right away, and the
  page makes it itself when it is not there yet.
- **It comes when a land needs something, and goes when nobody sees one any more:** on a phone at once, elsewhere after 10 s.
- **It breaks, or says nothing for 10 s?** Then another one takes its place and gets the same question. Goes that wrong too, then the page makes
  its lands itself from then on.
- **A land never waits for a city.** Twelve seconds after you come in, your device makes the city once more to keep it, when it
  has no file of it yet. With one worker, every new piece of a land waited for that, and who was put down there saw only sea.
- **Without a worker the page makes all of it,** and so it does for a photo: then `spare` has no end and all of it is there at once.
- **Another land in there:** a line in `makerOf` in `map/lands.ts`. A land that the worker does not know is made on the page.

In Chrome with built code, on `ubuntu-devbox`, the middle of 5 runs: how long until the first piece of the jungle is there.

|                                                             | One worker for all | One for the lands      |
| ----------------------------------------------------------- | ------------------ | ---------------------- |
| While a city is kept                                        | 965 ms             | 202 ms                 |
| The same on a phone, where the worker for cities went first | 1,448 ms           | 189 ms                 |
| Nothing else to do                                          | 74 ms              | 117 ms: it starts cold |
| On a phone, nothing else to do                              | 116 ms             | 129 ms                 |

The phone is not slowed down in there: a real one takes some 6 times as long. The second worker holds about 4 MB, its plan included, and some
10 MB more until the browser cleans up. On a phone both are there only while a city is kept. A page cannot see that memory runs short, so
neither of them goes earlier for that.

### Why one worker is enough

We wanted up to six. Then we measured how many pictures miss a piece: the code of the game and real pieces, on a clock that stands still while a
piece is made. A piece takes as long as it really took, times 6 or 12 for a slow device.

|                                                                                          | 1 worker | 2     | 4     | 6     |
| ---------------------------------------------------------------------------------------- | -------- | ----- | ----- | ----- |
| Running, the fastest boat (37 m/s) and car (46), nitro (58), and 120 m/s, on any of them | 0%       | 0%    | 0%    | 0%    |
| From all of it down to a street in 3 s, a PC                                             | 5.3%     | 3.9%  | 3.9%  | 3.9%  |
| The same, 6 times slower                                                                 | 12.0%    | 9.5%  | 5.8%  | 5.0%  |
| The same, 12 times slower                                                                | 22.8%    | 16.7% | 12.8% | 11.1% |

Who zooms like that sees the rough look in those pictures, for 0.43 s at most, and never a hole. Nobody can do it in the game.

**Measure again when** a piece gets bigger or more grows in it, something goes faster than 120 m/s, or the camera gets to zoom from far above. One
piece of 128 m took about 10 ms here, and at 46 m/s somebody needs less than one in a second. `Helper` is a class, so more of them is a
small change: `AT_WORK` in `draw/viewlands.ts` goes up too, and each needs the plan.

## Friends far apart

You are in the jungle and your friend is in the city: both just work, and the owner's device does little for it. It needs of a land only its
plan, and the trunks within 34 m of each player. Those it makes when somebody gets there, in squares of 128 m and four at most for one player,
and it keeps the last 96 squares (`KEEPS` in `map/lands.ts`). It never makes a piece.

Measured without a screen on the devbox, on 2027-01-03: the default city with its traffic, 8 players, 40 seconds each. They go straight on,
also through trunks, so this is the worst case. At full speed, and a phone is several times slower:

| 8 players                       | One tick, mean | Slowest 1% | Most for the land in one tick | Of a core |
| ------------------------------- | -------------- | ---------- | ----------------------------- | --------- |
| Spread over the city, in cars   | 2.0 ms         | 12.6 ms    | nothing                       | 7.2%      |
| Half of them in the jungle      | 1.4 ms         | 11.8 ms    | 2.6 ms                        | 5.0%      |
| Far apart in the jungle, 30 m/s | 0.5 ms         | 8.0 ms     | 9.3 ms                        | 1.8%      |
| Far apart in the jungle, 60 m/s | 0.6 ms         | 9.4 ms     | 8.2 ms                        | 2.1%      |
| In boats on its rivers          | 0.8 ms         | 10.3 ms    | 8.7 ms                        | 2.8%      |

- **Who is in the city does nothing for a friend in the jungle:** the rules on their page ask no plan and no trunk. `room/farapart.test.ts`
  guards that, and that the owner's device makes a square once. What is drawn goes by the camera, so not by friends, and no test holds that.
- **So the host does not make land ahead,** and there is no limit to how much it makes at a time. That was in the plan, and it would win nothing.
- **Look at it again when the host has more to do there:** guards or animals that it moves, more than 8 players, or something else than trunks
  that it has to know from further away. Then make it from 512 m, where a page also hears what is cut, ready at 256, the closest first and two
  at a time.
- **The plan is made in one tick, and everybody in the room waits for that,** also who is in the city. It happens once, when the first of them
  gets there: mostly 50 to 150 ms here. A page goes on for 0.39 s without news, so on a fast device nobody sees it. With a phone as the
  owner's device it can be longer than that, and then the city stands still for a moment: issue 791.

## Who makes a land

- Copy the tests of `map/jungle/jungle.test.ts` or `tools/testland.test.ts`: they ask the four rules of any `LandMaker`.
- **Something grows there?** Give `plants` in a piece, and the same trunks in `trunks`: the host asks only for those, and never makes a leaf.
- `soil` is the one place that says what is water, also for a town in the middle of a land. It is asked in every step.
- **One middle for all pieces is fine up to 50 km wide:** that is exact to 2 mm. The patterns of the sea and the fog fit in the grid of
  middles. Those of grass and sand do not, so you see a line between two pieces that count from another middle.
- **A land joins with `landsOf(city).join(land, maker)`.** Do that on every device as soon as it has the city, the one of the owner too, and
  again after a page loads or the owner changes. Who does not have it swims where the others walk.
- **A small land has one level of pieces,** and those come over `far`. So put in `far` whatever has to be there from the first picture on. It is
  asked for two looks: 0.6 m in a pixel for every look up to 4 m, and 4 m for all above that.
- **A big land says how many `levels` its pieces have.** Then a piece has everything that lies in its square, water too, and `far` is only seen
  where a piece is not ready. Which level is asked for which height: `SHARP` in `draw/viewlands.ts`.
- **Ground that runs over a hill needs its corners,** because the card lifts only those. So no long quads there: `isBumpy` in
  `map/jungle/flat.ts`.

## What changes there: cut paths, and things that are gone

**Nothing in the game cuts yet.** This is what a machete or a bulldozer will call.

| You want                                    | Use                                                            |
| ------------------------------------------- | -------------------------------------------------------------- |
| Cut what grows round a spot, so many m wide | `town.paths.cut(x, y, wide)`, in every step. 12 m wide at most |
| Know whether it is cut there                | `town.paths.isCut(x, y)`                                       |
| All that changed in one piece of a land     | `town.paths.patch(land, i, j)`: its dots, and what is gone     |
| What is near somebody, the closest first    | `town.paths.near(x, y, far)`                                   |

- **For every 2 m one yes or no,** in pieces of 128 m (`SQUARE`). It is the same on the device of the owner and on a page: a page cuts at once,
  and tells the owner's device by itself.
- **Whoever comes within 512 m of a piece gets it, and after that only what is new in it.** So who was away hears what they missed. It goes with the
  area messages, about four times a second: `room/pathnews.ts`.
- **Dense forest that is cut is as open as the forest beside it,** for who walks and who drives.
- **Bushes, ferns and climbers that are cut go out of the picture,** with their shadow, and trees stay: `draw/cutleaves.ts`. They only lose
  their size on the card, so no piece is made again for it. What is higher than 3 m counts as a tree.
- **To try it in a test build:** the cheats on the phone, "To the jungle", and then "Cut a path where you walk" or "20 km of cut paths, from
  here".
- **Small things that are gone are kept by piece too,** by themselves, as soon as `stands.take` is called for something on a land. What sails by,
  such as a ship, stays in the list for everybody.
- **The city keeps its one list,** `log` in `room/city.ts`. In a world without a land no message changed.
- **Every night all of it grows shut,** as the city is repaired. Who roams free has no nights, so there it stays.
- **A save keeps none of it,** the owner's word of 2027-01-03. After a load the land is whole again, also when the owner's page reloads in the
  middle of a game. Every page hears that, so nobody walks fast where the owner's device says slow.
- **Ever in a save?** That is built and tested, and not merged: branch `t3/world-gen-9c-save`. 20 km is 5 to 10 KB of the 48 KB, and paths get
  24 KB at most, about 30 km. A save of today has no such field, and reads well then.

## What is not there yet

- **Of a spot only what is solid is drawn,** as of a dead tree, and nothing on a land gives light. The passes for that read the patches of the
  city (`draw/viewpatches.ts`). What grows goes in `plants`.
- **The hill of the jungle has no waterfall,** and its rivers are as blue as those of the city.
- **The plantation, laboratories, village, camp and animals** are for after this plan. Nothing is kept free for them yet.
- **At night it is dark in there.** It needs a lamp.
- **No land is on the maps** of the phone and of the map maker. The big map of the phone never leaves the city, so who is on a land sees their own
  arrow at its edge. A friend off the map has their name there, with how far away they are.
- Nobody lives there, and there are no roads, shops or places to save.
- **Who is put down in the middle of a land sees the sea for a moment,** until the first pieces are there: with the cheat, or after a page loads.
  The rules ask the plan at once then, and that is made on the page. So it is for the device of the owner when a friend goes there first.

## For a big land, and for a second city

- `Shelter` in `play/sea.ts` files all shores of a land at once, when somebody first sails there. `Lands.at` asks one land after the other.
  Fine for a few small ones. Measure both for a coast of 400 km.
- The view keeps of each land on the screen its hills, how it looks from far away, and the pieces. What was not on the screen for 120
  pictures goes, a whole land too. `Shores` in `draw/viewstate.ts` has them.
- The game still goes through lists of the whole city in every step, also when everybody is on another land: the big ships, the haulers, the
  planes, the herds, the ferries and who can get in where. That grows with the city, and not with the number of lands.
- The rules know one city. A second one is for the task that makes it.
