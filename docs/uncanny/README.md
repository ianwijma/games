# Uncanny

Tin cans on a shelf, and you knock them down. A game of its own first, and later the light gun and
the shooting booth in Crime or Die. Alone, on your own phone: no room, no relay, no money.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The balls and guns, and what each does: [tools.md](tools.md). The shelves, and how to make one:
  [shelves.md](shelves.md).
- The shared part: `packages/tumble` (physics, and `src/cans/` with the stall that runs, the shelves, the
  places, the ring, drawing and sound). The game: `games/uncanny`. The machine in
  [Crime or Die](../crime-or-die/arcade.md#uncanny): `casino/cans.ts` and `designer/cans/`.

## Where it stands

| Step               | State                                                                   |
| ------------------ | ----------------------------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/msn85p6r)                      |
| 2. Grey test       | [Played](https://artifact.wijma.cloud/page/pjbpr6nc): decisions 8 to 15 |
| 3. Standalone game | Played, and the owner enjoys it. A beta                                 |
| 4. Crime or Die    | Played, and good to go: decision 17                                     |

## The game

| Part           | What it does                                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| The ring       | Goes where your thumb goes, a bit further, so the thumb never lies on what you aim at. Letting go throws. A mouse is the ring itself |
| Keys           | The arrows move the ring, the space bar throws, 1 to 6 take a ball or gun, R begins again                                            |
| A turn         | One throw with a ball. Four shots with the cork gun, or two with the shotgun                                                         |
| A can is down  | On its side, or off its shelf                                                                                                        |
| Stars          | Three with as few turns as `best`, one less for each turn more. You have two turns more than `best`                                  |
| Unlocking      | Stars bring five more balls and guns, the last one at 50 of 90. What you had stays: a better go on an old shelf counts               |
| Thirty shelves | Ten at the table, ten on the fence, ten at the fair. You may always go past one that you cannot do                                   |
| The last can   | Slow motion while it wobbles, for less than a second. Not when the phone asks for less movement                                      |
| Your game      | Stays in the browser: your stars, where you are, and what you throw with                                                             |
| The first time | Three tips, each when it matters: how to aim, that fewer balls is more stars, and what stars are for. Nothing to click away          |

In a preview the sheet with all shelves has a switch that opens everything.

## How it differs from Bonk a Cop

Agreed with that thread on 2026-12-30. Until now both were the same game with other pictures.

| Uncanny                          | Bonk a Cop                 |
| -------------------------------- | -------------------------- |
| You aim, and take your time      | You are quick              |
| Things stand on a shelf and fall | Things pop up out of holes |
| Real physics                     | Movement only              |

## The engine

Our own, shared with the dice (decision 15). The three engines were compared in a bench outside the repo,
`/home/ian/.t3/userdata/two-dice/bench/`. One ball at each stack, on PopOS, on 2026-12-30:

| What                                               | Ours        | Box3D 0.5.0  | Rapier 0.36.1  |
| -------------------------------------------------- | ----------- | ------------ | -------------- |
| Size with gzip (file)                              | 51 KB (129) | 226 KB (554) | 678 KB (1,884) |
| Five stacks stand for a minute                     | Yes         | Yes          | Yes            |
| Through a can at 8, 16 and 25 m/s (27 throws)      | 0           | 0            | 0              |
| Hit without a touch (12 near misses)               | 0           | 0            | 0              |
| Cans down of 21, mean of 20 throws                 | 14.25       | 13.70        | 15.30          |
| The same with very fine steps                      | 14.20       | 14.15        | -              |
| Cans down of 10, normal and very fine              | 5.40, 5.65  | 5.15, 5.30   | 5.50, -        |
| Deepest in each other, worst of 120 throws         | 8.6 mm      | 20.8 mm      | 14.7 mm        |
| Not still after 10 s, of 120 throws                | 3           | 0            | 112            |
| Worst picture with 21 cans                         | 0.80 ms     | 0.47 ms      | 0.40 ms        |
| A picture with 21 cans that stand still            | 0.48 ms     | 0.06 ms      | 0.20 ms        |
| The same shot, the same end, twice on one computer | Yes         | Yes          | Yes            |

The owner ran the speed test of the grey page on their iPhone: 21 cans and three balls end the same there
as on PopOS, to the last bit, in all three engines. A picture took 0.30 ms in ours, 0.09 in Box3D and 0.16
in Rapier.

**After that a fault was found and mended:** a can that spun on its rim got faster by itself, so a few never
came to rest. The game has the mended engine, and the grey page still has the old one.

What was learned:

- **A fast ball needs more looks in a picture, and only then.** A contact that is seen from afar
  counts as a flat wall. A ball that only just misses a can then hits it all the same.
- **A near miss is the test for that,** not a hit.
- **Add the energy up.** Every stack stood and nothing went through anything, and still there was energy
  out of nothing. Only the sum showed it.
- **Without some resistance against rolling, cans roll on for ever.**
- **Falling wood in a line does not work here.** You throw from the front, so it falls to the back.
  A thing in balance does: take cans off one side, and the other side goes down.
