# Road

A road with four lanes, a car that only goes faster and traffic that is always too slow: the rules, the
drawing and the sound, for every game that wants one. No Brakes uses it, and Crime or Die will.

It knows **no goals, no records and no money**. A game says which street and which car, taps for the
player, and hears what happened. There is no physics engine in it: a car is a spring to its lane.

## Use it

```ts
import {
  createDrawer,
  createRoadSound,
  createScene,
  createShow,
  DUSK,
  newDrive,
  STEP,
  step,
  tap,
} from "@games/road";

const drive = newDrive(seed); // the same seed is the same road, for everybody
const drawer = createDrawer(canvas, DUSK); // fails without WebGL 2
const scene = createScene(DUSK, { body: "wedge", paint: "#ff8a2b", second: "#f4f1ea" });
const show = createShow(); // the camera, sparks, the police and the crash
const sound = createRoadSound();
scene.best = 1200; // a line of gold there, or null

tap(drive, -1); // one lane to the left

// Every picture: as many steps as fit in the time, and never longer ones.
const told = [];
while (owed >= STEP) {
  step(drive);
  told.push(...drive.told);
  owed -= STEP;
}
show.next(drive, told, seconds);
drawer.draw(scene.fill(drive, show, owed));
sound.play(drive, told, true);
```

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
