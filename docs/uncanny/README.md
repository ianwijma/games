# Uncanny

Tin cans on a shelf, and you knock them down. A game of its own first, and later the light gun and
the shooting booth in Crime or Die. Alone, on your own phone.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).

## Where it stands

| Step               | State                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/msn85p6r)                                               |
| 2. Grey test       | [To play](https://artifact.wijma.cloud/page/pjbpr6nc): three ways to play, four to aim, three engines |
| 3. Standalone game | After the owner played the grey test                                                             |
| 4. Crime or Die    | After the standalone game                                                                        |

## How it differs from Bonk a Cop

Agreed with that thread on 2026-12-30. Until now both were the same game with other pictures.

| Uncanny                                | Bonk a Cop                             |
| -------------------------------------- | -------------------------------------- |
| You aim, and take your time            | You are quick                          |
| Things stand on a shelf and fall       | Things pop up out of holes             |
| Real physics                           | Movement only                          |

`games/crime-or-die/src/casino/popups.ts` belongs to Bonk a Cop. The half of it with cans goes when
step 4 is built.

## The engine

Two dice leads the comparison, for dice and cans together. Outside the repo, in
`/home/ian/.t3/userdata/two-dice/bench/`. The part for cans:

| File              | What                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------- |
| `touch_can.rs`    | Where a can touches a can, a block or a ball. Really round, with a round rim             |
| `cans.rs`         | The stacks of a real stall                                                               |
| `bin/cans.rs`     | What has to hold: `sh cans.sh`                                                           |
| `truth.sh`        | The same shots with very fine steps, to see which engine is the closest                  |

Measured on 2026-12-30 on PopOS, one ball at each stack:

| What                                                 | Ours        | Box3D 0.5.0  | Rapier 0.36.1  |
| ---------------------------------------------------- | ----------- | ------------ | -------------- |
| Size with gzip (file)                                | 51 KB (129) | 226 KB (554) | 678 KB (1,884) |
| Five stacks stand for a minute                       | Yes         | Yes          | Yes            |
| Through a can at 8, 16 and 25 m/s (27 throws)        | 0           | 0            | 0              |
| Hit without a touch (12 near misses)                 | 0           | 0            | 0              |
| Cans down of 21, mean of 20 throws                   | 14.25       | 13.70        | 15.30          |
| The same with very fine steps                        | 14.20       | 14.15        | -              |
| Cans down of 10, normal and very fine                | 5.40, 5.65  | 5.15, 5.30   | 5.50, -        |
| Deepest in each other, worst of 120 throws           | 8.6 mm      | 20.8 mm      | 14.7 mm        |
| Not still after 10 s, of 120 throws                  | 3           | 0            | 112            |
| Worst picture with 21 cans                           | 0.80 ms     | 0.47 ms      | 0.40 ms        |
| A picture with 21 cans that stand still              | 0.48 ms     | 0.06 ms      | 0.20 ms        |
| The same shot, the same end, twice on one computer   | Yes         | Yes          | Yes            |

The owner ran the speed test of the grey page on their iPhone: 21 cans and three balls end the same there
as on PopOS, to the last bit, in all three engines (`node same.mjs`). A picture took 0.30 ms in ours,
0.09 in Box3D and 0.16 in Rapier.

What was learned:

- **A fast ball needs more looks in a picture, and only then.** A contact that is seen from afar
  counts as a flat wall. A ball that only just misses a can then hits it all the same.
- **A near miss is the test for that,** not a hit: `edge` in the checks.
- **Without some resistance against rolling, cans roll on for ever.**
- **Falling wood in a line does not work here.** You throw from the front, so it falls to the back.
  A thing in balance does: take cans off one side, and the other side goes down.
