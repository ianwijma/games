# Claw

A claw machine where every toy is really there: physics, drawing and sound, for every
game that wants one. The claw machine game uses it, and Crime or Die.

It knows **no rules, no money and no prizes**. A game says what its toys are made of and
gives each a number of its own. It hears which one fell in the hole, and decides what that
is worth. The machine itself, its light and the sound come from
[`@games/stage`](../stage/README.md).

**The claw never cheats.** A game says once how strong it is, and then it grabs as hard at
every play. Whether it holds is only up to how the toy lies in it.

## Use it

```ts
import { canPlay, createDrawer, createMotion, createSound, loadEngine } from "@games/claw";

if (!canPlay()) return sayThatTheBrowserIsTooOld(); // iPhones before iOS 16.4
const engine = await loadEngine(); // about 57 KB, the first time only

const box = engine.open({ seed, shapes, toys: [{ kind: 0, tag: 7 }] }); // they fall in
const drawer = createDrawer(canvas, look, box.facts);
const motion = createMotion();
const sound = createSound({ isHard: (kind) => kind === BALL });

// 60 times a second, always. Run more steps, never longer ones.
box.stick(x, z); // from -1 to 1
box.step();
motion.keep(box);
for (const toy of box.fallen) {
  // toy.tag is your own number for it. It is out of the box now.
}

// For every picture: `part` is how far we are between the last two steps.
drawer.draw({ ...motion.between(part), lamps, lean });
```

`games/claw-machine/src/play.ts` is the whole of it in 300 lines.

| You want                              | Call                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| A full machine, already at rest       | `engine.open({ seed, shapes, toys, full: true })`                              |
| A machine from a list of what is left | The same: the list is all it needs                                             |
| The claw down                         | `box.drop()`: false when it is busy, or toys still fall in                     |
| What the claw does now                | `box.phase`: steer, down, shut, up, home, open                                 |
| Another claw                          | `claw: { grab, pace }` in `open` and `load`: how strong and fast. 1 is normal  |
| More toys                             | `box.pour(toys)`. One that rolls in the hole by itself is poured in once more  |
| A box that can get empty              | `box.nudge(3)` after a play: fewer within reach, and the others hop closer     |
| Keep it                               | `box.save()`, about 32 bytes a toy, and `engine.load(bytes, { seed, shapes })` |
| The same, but some toys went since    | `engine.load(bytes, { seed, shapes, only: (toy) => stillThere(toy.tag) })`     |
| A stick under a thumb                 | `pushStick(x, y, most)`: where the knob goes, and how fast the claw            |
| Pictures of the toys, for a shelf     | `portraits(looks, { size, ground, light })`                                    |

## Toys

A toy is balls and rods with round ends (`ToyShape`), and that is also what you see: a
`ToyLook` has the same limbs, with colours. Limbs of one colour flow over into each
other, as cloth does. Eyes and a nose are limbs that the physics know nothing of.

`src/animals.ts` has eight of them for every game: `BEAR.shape`, and `BEAR.look({ main,
light })` in your own colours.

- **Its limbs, weight, `grip` and `rolls` are all that the physics know of a toy.** Plush has
  a grip of 0.55, rubber 0.35. A small difference does nothing: gold toys that were heavier
  and smoother were won as often as the others, over 1,800 plays.
- **Shape counts most.** A flat pistol of 115 grams never came out in 211 plays. Thicker, 65
  grams and rougher it does, one or two times in ten. What lies flat needs room below it.
- **Leave `rolls` above 0.** Without it a toy turns out of the claw.
- **What has flat sides is a block** (`blocks`): its size, how round its edges are, and how far
  it leans. Limbs and blocks go together in one toy, as in a pistol. A box with a block in it
  works about twice as hard: 0.5 ms a step with 24 things.

## Good to know

- **The same seed and the same calls give the same box**, to the last bit. An iPhone and
  a computer were compared on 2026-12-29.
- **A save has the toys, not the claw.** It hangs above the hole again after a load, and
  what it held falls down.
- **It costs 0.2 ms a step with 30 toys**, and 0.5 with 60.
- **You see where a toy lies from the side**: `lean` in the scene goes a little to the
  left or the right. And the light comes nearly straight from above, so the shadow of the
  claw shows where it comes down.
- The canvas has to be new for every `createDrawer`: `dispose()` gives the graphics card
  back, and that canvas stays empty.

## Change the physics

The engine is Rust, in [`engine/`](engine/README.md). The compiled file `src/engine.wasm`
is in git, so nobody needs Rust to work on a game. After a change there, run
`engine/build.sh` and commit the file: CI builds it again and fails when it is another one.
