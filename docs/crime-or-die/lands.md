# Lands beside the city

Status: what a land is, the rules there and the drawing are built (task 6 of [the plan](research/world-generation/plan/steps.js)). **No land
is in the game yet.** There is a test land, 302.4 km east of the city, behind a test tool.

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
| Drawing it                                          | `draw/viewlands.ts`                 |
| The test land                                       | `tools/testland.ts`                 |

**To see it:** in a test build, the cheats on the phone, "Test land, 302 km away". Everybody presses it for their own page, and again after
loading that page: the test land is not in the world from the beginning.

## Who makes a land

- Copy the tests of `tools/testland.test.ts`: they ask the four rules of any `LandMaker`.
- `soil` is the one place that says what is water, also for a town in the middle of a land. It is asked in every step.
- **One middle for all pieces is fine up to 50 km wide:** that is exact to 2 mm. The patterns of the sea and the fog fit in the grid of
  middles. Those of grass and sand do not, so you see a line between two pieces that count from another middle.
- **A land joins with `landsOf(city).join(land, maker)`.** Do that on every device as soon as it has the city, the one of the owner too, and
  again after a page loads or the owner changes. Who does not have it swims where the others walk.
- `far` is asked for two looks: 0.6 m in a pixel for every look up to 4 m, which also lies under the pieces, and 4 m for all above that.
- The pieces come over `far` and do not take its place. Put in `far` whatever has to be there from the first picture on.

## What is not there yet

- **Only what is solid is drawn of a thing:** a tree has a trunk and no crown, and nothing on a land gives light. The passes for that read the
  patches of the city (`draw/viewpatches.ts`).
- **No land is on the maps** of the phone and of the map maker.
- Nobody lives there, and there are no roads, shops or places to save.
- Pieces are made on the page and not in the worker: two in a picture, of all lands together. For a photo, all of them at once.

## For a big land, and for a second city

- `Shelter` in `play/sea.ts` files all shores of a land at once, when somebody first sails there. `Lands.at` asks one land after the other.
  Fine for a few small ones. Measure both for a coast of 400 km.
- The view keeps of each land on the screen its hills, how it looks from far away, and the pieces. What was not on the screen for 120
  pictures goes, a whole land too. `Shores` in `draw/viewstate.ts` has them.
- The game still goes through lists of the whole city in every step, also when everybody is on another land: the big ships, the haulers, the
  planes, the herds, the ferries and who can get in where. That grows with the city, and not with the number of lands.
- The rules know one city. A second one is for the task that makes it.
