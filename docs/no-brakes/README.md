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
| 3. Grey test       | [To play](https://artifact.wijma.cloud/page/tr28zc4c) |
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

## Drawing and sound

- **One drawer, several looks** (`draw/look.ts`). A look is only colours, light, what stands along the road,
  and big pixels or not. Boxes with round edges in one call to the graphics card, soft spots for shadows and
  lamps, and no picture files.
- **Not on `packages/stage`,** only with its tools: the stage has no fog, and its shadows are for one table.
- **What feels fast:** the view gets wider with the speed, posts and lamps close to the road, and the camera
  that comes after the car. Shaking and wind are off for somebody who wants less movement.
- **The sound follows what happens:** a motor with gears, joints in the road that tick quicker and quicker,
  and every car that you pass. The first version was one flat wall of motor. Measuring showed it: the loudness
  was the same in every quarter second, also in a crash. Now a crash is 12 dB above the drive.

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

| What a near miss gives | Points a second, driving safely | Driving close |
| ---------------------- | ------------------------------- | ------------- |
| Only speed             | 80                              | 85            |
| Only points            | 84                              | 330           |
| Both, as it is now     | 89                              | 365           |

Close is out of the way 0.42 s before, by a computer that looks away for a moment now and then. At 0.3 s its
drives become half as long. A person will do less well: the grey test keeps what really happens.

- **Always a way through?** The tests drive 12 roads for four minutes with each way to steer. Holding is
  the slowest: in a wider test of 100 roads, with hands that react 40 times a second, it got through 99.
- **Today's road is fair too:** a way through on all of 100 roads of 400 seconds.
