# Lands beside the city

Status: what a land is, the rules there and the drawing are built (task 6 of [the plan](research/world-generation/plan/steps.js)). **No land
is in a release yet.** A test build has the first piece of [the jungle](#the-jungle), 700 m wide, 2.5 km east of the city. It also has a test
land, 302.4 km east, for who presses a button.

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
| What can grow there, and how big it is              | `map/plants.ts`                     |
| How a plant looks, and the opening over somebody    | `draw/leaves.ts`, `viewleaves.ts`   |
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
- **Every plant has a cell of its own in a grid,** and only the dice of that cell say whether it is there. So nothing has to be stored, and a
  square never asks what grows in the one beside it. See `map/jungle/planting.ts`.
- **Two kinds of forest:** high trees with room between them, and dense forest along the river and in patches. There nobody does more than
  2 m/s: `LIES` in `play/ground.ts`, one number.
- **Trunks stop people, cars and bullets.** They go in the same list as the trees of the city: `kerbsNear` in `play/nearby.ts`. Bushes do not.
- **No tree of a land burns or goes away:** `stays` in `play/kerb.ts`. It would stop nobody any more and still be in the picture, because a
  piece does not know what is gone. Who changes that gives a tree a key out of its cell in the grid. Now the key has its number in the
  square, and that is another one as soon as something else grows there.
- **The leaves open up 8 metres around everybody on the screen,** at most 8 people. A bush does not: it hides you from others, and only you see
  yourself in it. The opening is cut pixel by pixel in `draw/shaders/leaf.ts`.
- **A crown is some heaps of leaves at different heights,** 16 bytes each. That is why it leans when you walk, and why it is cheap.
- The shader and the picture of the leaves are made when the first forest comes in view. A city has neither.

## Who makes a land

- Copy the tests of `map/jungle/jungle.test.ts` or `tools/testland.test.ts`: they ask the four rules of any `LandMaker`.
- **Something grows there?** Give `plants` in a piece, and the same trunks in `trunks`: the host asks only for those, and never makes a leaf.
- `soil` is the one place that says what is water, also for a town in the middle of a land. It is asked in every step.
- **One middle for all pieces is fine up to 50 km wide:** that is exact to 2 mm. The patterns of the sea and the fog fit in the grid of
  middles. Those of grass and sand do not, so you see a line between two pieces that count from another middle.
- **A land joins with `landsOf(city).join(land, maker)`.** Do that on every device as soon as it has the city, the one of the owner too, and
  again after a page loads or the owner changes. Who does not have it swims where the others walk.
- `far` is asked for two looks: 0.6 m in a pixel for every look up to 4 m, which also lies under the pieces, and 4 m for all above that.
- The pieces come over `far` and do not take its place. Put in `far` whatever has to be there from the first picture on.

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
- **Small things that are gone are kept by piece too,** by themselves, as soon as `stands.take` is called for something on a land. What sails by,
  such as a ship, stays in the list for everybody.
- **The city keeps its one list,** `log` in `room/city.ts`. In a world without a land no message changed.

## What is not there yet

- **What is cut is not in a save yet,** and you do not see it: the plants are still drawn.

- **Of a spot only what is solid is drawn,** as of a dead tree, and nothing on a land gives light. The passes for that read the patches of the
  city (`draw/viewpatches.ts`). What grows goes in `plants`.
- **From above the jungle has no crowns:** with more than 0.6 m in a pixel you see only its floor.
- **At night it is dark in there.** It needs a lamp.
- **No land is on the maps** of the phone and of the map maker.
- Nobody lives there, and there are no roads, shops or places to save.
- Pieces are made on the page and not in the worker: at most two in a picture, and only one when that already took too long. For a photo, all of
  them at once.

## For a big land, and for a second city

- `Shelter` in `play/sea.ts` files all shores of a land at once, when somebody first sails there. `Lands.at` asks one land after the other.
  Fine for a few small ones. Measure both for a coast of 400 km.
- The view keeps of each land on the screen its hills, how it looks from far away, and the pieces. What was not on the screen for 120
  pictures goes, a whole land too. `Shores` in `draw/viewstate.ts` has them.
- The game still goes through lists of the whole city in every step, also when everybody is on another land: the big ships, the haulers, the
  planes, the herds, the ferries and who can get in where. That grows with the city, and not with the number of lands.
- The rules know one city. A second one is for the task that makes it.
