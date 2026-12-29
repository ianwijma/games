# No Brakes

A car that only goes faster, traffic that is always too slow, and the police behind you. A game of its
own first, and later the cabinets in Crime or Die. Both use the same rules, movement, drawing and sound.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part: `packages/road`.

## Where it stands

| Step               | State                                              |
| ------------------ | -------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/ks0mpuc5) |
| 2. Rules, shared   | Built: `packages/road/src`                         |
| 3. Grey test       | Being built                                        |
| 4. Standalone game | After the owner played the grey test               |
| 5. Crime or Die    | When the owner is happy with the standalone game   |

## The rules, and why they look like this

- **Plain JSON and pure functions,** with luck from a seed, in fixed steps of 1/120 second. So a drive can
  be played again exactly from its seed and what the hands did.
- **All traffic drives equally fast.** Seen from the traffic it stands still and you go past it, so the
  road is a course that can be checked beforehand.
- **The road never looks at how you drive.** The same seed is the same road for everybody. That makes a
  road of the day, and the car of a friend beside you, cheap.
- **Mostly the lane where you just were is closed.** So standing still is never the answer for long.
- **No physics engine.** The car is a spring to where you want it, and a crash is a few sums for the eye.

## Numbers

Measured with the real rules of both, 60 roads each.

| What                                    | Today in Crime or Die | New           |
| --------------------------------------- | --------------------- | ------------- |
| Speed at the start, and after a minute  | 54 and 125 km/h       | 126 and 243   |
| Lanes to cross in the first ten seconds | 1.1                   | 4.4           |
| The same after two minutes              | 5.1                   | 11.2          |
| Seconds that you see a row coming       | 4.2, later 1.8        | 14, later 5.1 |

| Camera             | Traffic that is hidden |
| ------------------ | ---------------------- |
| On the bumper      | 18%                    |
| Low behind the car | 10%                    |
| Behind, 4.5 m up   | 4%                     |
| High, 7.5 m up     | 1%                     |

- **Always a way through?** The tests drive 12 roads for four minutes with each way to steer. Holding is
  the slowest: in a wider test it got through 23 of 24 roads.
- **Today's road is fair too:** a way through on all of 100 roads of 400 seconds.
