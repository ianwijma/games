# Islands of every size: where it stands

Number 11 of [the plan](plan/steps.js). **Paused by the owner on 2027-01-03:** speed first, and what the jungle needs. Nothing of it is in the game,
and nothing is stored anywhere. This page says what is there, so that somebody else can go on.

## What is there

Four branches, each on top of the one before it, but for the types: those stand on their own.

| Branch                          | Pull request | What                                                                             | State                                                                                            |
| ------------------------------- | ------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `t3/world-gen-11a-atlas`        | 781          | The atlas, `Lands.at` for many lands, and a sea that asks a land for its shore   | Done. Reviewed once, and the points of that are fixed. Nobody looked at the fixes                |
| `t3/world-gen-11b-net-refactor` | 786          | The net, coast, rivers and ground of the jungle in `map/landform/`, for any size | Done. Not reviewed. The jungle is the same to the last bit, over 24 seeds                        |
| `t3/world-gen-11c-plan-types`   | 787          | Types for number 12: gates for a river and a railway, towns, roads, railway      | Done. Not reviewed                                                                               |
| `t3/world-gen-11d-wild-plan`    | none         | The plan of a land of any size, in `map/wild/`. It has 11b and 11c in it         | **Half done.** It runs for every size. It has no tests, and nobody looked at a picture of it yet |

## The plan of a land: numbers

The branch 11d, Node 24 on PopOS, on a busy machine, 15 seeds of each size. The middle one, and the slowest:

| Wide, with its sea | Time        | Memory | Towns  | Gates of a town |
| ------------------ | ----------- | ------ | ------ | --------------- |
| 12 km              | 35 ms, 43   | 1.0 MB | none   |                 |
| 16.8 km            | 35 ms, 47   | 1.0 MB | none   |                 |
| 30 km              | 80 ms, 123  | 1.2 MB | 1 to 2 | 2 to 4          |
| 58 km              | 75 ms, 117  | 1.6 MB | 3      | 4 to 6          |
| 116 km             | 72 ms, 114  | 2.7 MB | 6      | 3 to 7          |
| 230 km             | 84 ms, 88   | 4.1 MB | 11     | 3 to 7          |
| 462 km             | 120 ms, 154 | 7.0 MB | 20     | 1 to 7          |

## How the plan is made

`planOf` in `map/wild/plan.ts`. The order says who gives way.

1. **Coast and rivers** from `map/landform/`.
2. **Towns** (`towns.ts`), the biggest first. Each wants dry land all round, and best of all one river right through it, in on one side and out on the
   other. Its middle lies on the grid of 840 m.
3. **Roads** (`ways.ts`) grow over the net out of all towns at once. A town with fewer than three gets one to the coast.
4. **Gates:** first the river, then the roads, then the railway, at least 46 degrees apart. Two roads from nearly the same side share a gate.
5. **A railway** from the biggest town to the next, three stops at most, and only where both towns have room for its gate.
6. **Hills** (`hills.ts`) where no water, town or coast is close. So rivers run through flat valleys, and the ground round a town is level.

## What comes next

1. **Look at the plan from above** before anything else: bends of roads, roads that run along in a river, hills in squares.
2. **Tests for `map/wild/`.** The same plan twice. Gates by `GATE_RULES`. Every line ends right on its gate. No road through the ground of a town, or
   in the sea. Height 0 in rivers and round towns. Two towns never over each other. Every town has a road.
3. **Look at these, I am not sure of them:**
   - On a land of 462 km some town had one gate only. The town maker was measured with three or more.
   - With a river close to the edge of a town, `roomBy` can turn a road up to 90 degrees to find room.
   - A road over a river is a bridge, and then no boat gets by. `soil` knows one thing for each spot.
4. **The pieces,** a `LandMaker` in `map/wild/`: ground, water and simple plants. It needs a soil for a road at the end of `SOILS` in `map/land.ts`,
   with a line in `LIES` of `play/ground.ts` and in `LOOK` of `draw/landlists.ts`. Hills lie all over such a land, so long quads may only go as
   far as one cell of the hills. A land of over 50 km needs more than one middle for its pieces.
5. **Put them in the world:** the atlas in `landsOf` and `makerOf` of `map/lands.ts`, inside the check for a test build. A marker in
   `scripts/check-test-tools.mjs`, and a cheat that brings you to each land.
6. **Measure** how quickly a world of 36 lands opens against one of two.

## Questions that wait

The lead has both on the list for the owner. Each is one line to change.

- **What lies where?** Proposal: one land of about 50 km close to the city in the west, one continent of about 400 km some 200 km away, and dice for the
  rest, up to 36 lands. The jungle stays where it is.
- **Is there a town on every land?** Proposal: none on the smallest, 3 on 50 km, and 20 at most on a continent.

## To try it again

My scripts are in `~/.cache/worldgen-11` on PopOS, a few KB: `print.ts` is the fingerprint of the jungle, `plans.ts` times the plans and draws them as
pages, `sizes.ts` and `measure.ts` are for the tables. Each has the path of my worktree in it. Build one with esbuild (`--bundle --format=esm
--platform=node`) and run it with Node 24.
