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
| Where lands of every size lie                       | `map/atlas/atlas.ts`                |
| What lies there, for who walks, drives and sails    | `play/ground.ts`, `play/sea.ts`     |
| How high the ground is, in the city and outside     | `highAt(city, x, y)`; `view.high`   |
| Drawing it: what is on the screen, and on the card  | `draw/viewlands.ts`                 |
| The same as lists of numbers, without a card        | `draw/landlists.ts`                 |
| What the worker makes of it                         | `draw/landhelp.ts`                  |
| What can grow there, and how big it is              | `map/plants.ts`                     |
| How a plant looks, and the opening over somebody    | `draw/leaves.ts`, `viewleaves.ts`   |
| Coast, rivers and ground of a land of any size      | `map/landform/`                     |
| The jungle                                          | `map/jungle/`                       |
| The test land                                       | `tools/testland.ts`                 |

**To see it:** in a test build, the cheats on the phone, "Test land, 302 km away". Everybody presses it for their own page, and again after
loading that page: the test land is not in the world from the beginning.

## The atlas: islands of every size

`atlasOf` in `map/atlas/atlas.ts` says which lands lie in a world, where, and how big each is: up to 36, from a rock of 10 km to a continent of 400. **No
world has them yet.** That comes with who makes such a land.

- **It follows from the seed of the city.** Nobody stores it, and working it out takes 0.2 ms.
- **Squares in squares,** from 537.6 km down to 16.8. Dice say whether a square is a land, sea, or falls apart in four. A land stays in its own
  square, so no two can lie over each other. The middle of each lies on the grid of middles.
- **Every world has one of about 50 km, some 6 km west of the city, and a continent of over 400 km behind it.** `SURE` in there has both.
- **A square with something of the city or its jungle in it falls apart,** and the smallest stay sea. So those two lie where they always lay.
- Of the smallest lands a third is a jungle. All others are wild land.

## The jungle

**To see it:** in a test build, the cheats on the phone, "To the jungle". It is in every world there from the beginning, so nobody has to
press anything for the others.

- **Hidden in a release.** `landsOf` in `map/lands.ts` has it behind the literal check of `NEXT_PUBLIC_TEST_TOOLS`, so the bundler leaves all of
  `map/jungle/` out. `scripts/check-test-tools.mjs` looks for its name in every build of the site.
- **It follows from the seed of the city,** and lies further east when the city is wider.
- **The plan is made on a net of 160 by 160 cells** of 105 m: first the coast, then the rivers. Water goes up from the sea, always to the
  lowest cell first, so every cell knows its way down. Then rain runs down those ways, and where a lot of it meets is a river. Half a river is
  58 m wide at most, for boats, and here and there it has a lake. About 700 KB, in less than 0.1 s.
- **Every line of the plan is filed by its cells.** So whoever asks what lies at a spot looks at a few pieces of a line.
- **The net, the coast, the rivers and how the ground is cut are in `map/landform/`,** for a land of any size. The net always has 160 by 160
  cells, and those are wider on a larger land: `netOf(wide)`. All shapes and rivers get bigger with it, and the coast is cut finer, so close by
  it looks the same. Coast and rivers take 31 ms for 16.8 km and 93 ms for 460 km, in Node on PopOS.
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

The worker that makes cities (`room/helper.ts`) makes the lands too, one thing at a time: the plan, the look from far away, or one piece as
lists for the card. The page only puts them there, two in a picture at most.

- **The page asks, in `draw/viewlands.ts`, and the worker answers, in `draw/landhelp.ts`.** Two questions at once at most: what is closest to the
  camera can be another piece a moment later.
- **It asks ahead.** From 1,500 m before a land its plan and its rough look, and the pieces that the camera reaches within 120 pictures.
- **Both make the same,** because a land follows from its name, its seed and its place. So whoever walks there asks the plan right away, and the
  page makes it itself when it is not there yet.
- **On a phone the worker goes while you play, for its memory.** Close to a land it comes back, and it goes again when nobody sees that land any
  more.
- **There is one worker, and a city goes before.** Who gets close to a land while it makes or keeps a whole city waits for that, and sees the sea
  until then. That goes with a second worker.
- **Without a worker the page makes all of it,** and so it does for a photo: then `spare` has no end and all of it is there at once.
- **Another land in there:** a line in `makerOf` in `map/lands.ts`. A land that the worker does not know is made on the page.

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

## What is not there yet

- **Of a spot only what is solid is drawn,** as of a dead tree, and nothing on a land gives light. The passes for that read the patches of the
  city (`draw/viewpatches.ts`). What grows goes in `plants`.
- **The hill of the jungle has no waterfall,** and its rivers are as blue as those of the city.
- **The plantation, laboratories, village, camp and animals** are for after this plan. Nothing is kept free for them yet.
- **At night it is dark in there.** It needs a lamp.
- **No land is on the maps** of the phone and of the map maker.
- Nobody lives there, and there are no roads, shops or places to save.
- **Who is put down in the middle of a land sees the sea for a moment,** until the first pieces are there: with the cheat, or after a page loads.
  The rules ask the plan at once then, and that is made on the page. So it is for the device of the owner when a friend goes there first.

## For a big land, and for a second city

- **A land with a long coast answers `offShore`:** how many metres out of its shore a spot is. Without it `Shelter` in `play/sea.ts` files all its
  shores when somebody first sails there: 180 ms for a coast of 400 km, and then 0.6 ms for each new spot.
- **How many lands there are makes no difference.** `Lands.at` has them filed by squares of 67.2 km, so it asks one or two: 26 ns with 2 lands and
  with 36.
- The view keeps of each land on the screen its hills, how it looks from far away, and the pieces. What was not on the screen for 120
  pictures goes, a whole land too. `Shores` in `draw/viewstate.ts` has them.
- The game still goes through lists of the whole city in every step, also when everybody is on another land: the big ships, the haulers, the
  planes, the herds, the ferries and who can get in where. That grows with the city, and not with the number of lands.
- The rules know one city. A second one is for the task that makes it.
