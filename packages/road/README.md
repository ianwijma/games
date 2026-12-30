# Road

A road with four lanes, a car that only goes faster and traffic that is always too slow: the rules, the
drawing and the sound, for every game that wants one. No Brakes uses it, and so do the machines in the
arcades of Crime or Die.

It knows **no goals, no records and no money**. A game says which street and which car, taps for the
player, and hears what happened. There is no physics engine in it: a car is a spring to its lane.

## Use it

```ts
import { createRoad, DUSK } from "@games/road";

const road = createRoad(box, {
  street: DUSK,
  car: { body: "wedge", paint: "#ff8a2b", second: "#f4f1ea" },
  stepped: (drive) => {}, // after every step: `drive.told` is what happened, `drive.over` whether it ended
  pictured: (moment) => {}, // after every picture: points, speed, and how long the police stays
}); // fails without WebGL 2
road.resize(width, height);

// The computer drives until somebody begins.
road.line = 1200; // a line of gold there, or null
road.begins(seed); // the same seed is the same road, for everybody
road.tap(-1); // one lane to the left
```

It puts a canvas in the box, runs the steps, the pictures and the sound, and waits when somebody was away.
Below it lie the parts, for who needs only one of them: `newDrive`, `step` and `tap` are the rules, `createDrawer`,
`createScene` and `createShow` the picture, and `createRoadSound` the sound. `mostPoints(seconds)` says which score
can be true, for who has to believe one that comes from another device.

| `told`   | When                                                                              |
| -------- | --------------------------------------------------------------------------------- |
| `pass`   | You are past something. How close, and what it was                                |
| `near`   | A near miss: `grade` 1 to 3, and how many in a row                                |
| `scrape` | You touched something beside you. The police is there for `drive.hot` seconds     |
| `free`   | The police gave up                                                                |
| `over`   | Into the back of something (`crash`), or a second bump with the police (`caught`) |

## Good to know

- **A drive is plain JSON.** Copy it, keep it, or play it again from its seed and the taps.
- **`createFingers` tells taps from swipes.** A swipe to the right may begin on the left half, where a tap
  means left. It learns what somebody does: who taps never waits, and who swipes never goes the wrong way
  first. When it guessed wrong it makes that good within the same swipe. Keep the `habit` for the next time.
- **The road never looks at how somebody drives.** So a seed is a road, and the road of a day is a seed.
- **It is always fair, and a test proves it.** `everybody.ts` drives a road with everybody who could, all at
  once. As long as one of them has touched nothing there is a way. Change something in `course.ts`, and run
  `way.test.ts`: the driver by the computer (`bot.ts`) misses a way now and then, so it proves nothing.
- **Behind a van or a truck the lane is always open.** With a low camera you cannot see past one, and a car
  behind it would be a crash that is not your fault.
- **There is always a car close by.** Rows are a time apart, so at a high speed they are far apart. Queues in
  lanes that nobody needs fill that up: cars so close to each other that nobody drives in between. Spread
  them out, and they hide what comes after them. An empty road looked like a mistake to somebody who played it.
- **Something long along the road goes when all of it is behind the camera,** not when its beginning is.
  `each` in `roadside.ts` wants to know how long it is.
- **A new car to drive** is a function in `draw/cars.ts` (could be real) or `draw/odd.ts` (could not), a name in
  `Body`, and nothing else. A test checks that it is as wide as the rules say and low enough to see over.
- **A new street** is a look in `draw/look.ts`, and what stands along it in `draw/roadside.ts`.
- **New traffic** is a function in `draw/traffic.ts` with how much of the traffic it is. The rules know a car, a
  van and a truck; how they look is drawn from their number.
- **A look is only colours,** light, what stands along the road, and big pixels or not. The rules do not know it.
- **Reduced motion:** `createShow(LOW, { calm: true })` has no shaking, no wind, no snow in the air and
  no pushes of the camera.
- **The motor falls silent by itself** 0.4 seconds after the last picture, because a hidden tab draws none.
