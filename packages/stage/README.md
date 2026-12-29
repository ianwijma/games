# Stage

Draws a machine or a table in 3D, in the light of a room, and makes its sound. The coin
pusher came first; what every such game needs moved here on 2026-12-29, without a change
in any picture. WebGL 2, no dependencies, no image files and no sound files.

It knows **no physics, no rules and no pieces**. A game or a package puts its own things
on it.

## Use it

```ts
import { createDesk, createStage } from "@games/stage";

const stage = createStage(
  canvas,
  look, // the light, the room, the camera, chunky pixels or not
  {
    parts, // the machine as boxes with round edges: wood, brass, felt, a lamp
    signs, // what is printed on it. stage.repaint("name") paints one again
    movers: ["shelf"], // names for `moves` of a part or a sign
    show, // points that have to be in the picture
    reach: { from, to }, // a block with everything in it that has light or shadow
  },
  (gl) => ({ load, shade, draw }), // your own things, see below
);
stage.resize({ width, height, top, bottom }, dots);
stage.draw({ moves: [[0, 0, shelfZ]], lamps, ...yourOwn });
```

| You want                       | It is                                                                       |
| ------------------------------ | --------------------------------------------------------------------------- |
| A leaning thing                | A box that stands upright, with a `turn`                                    |
| A lamp                         | A box with a material of the kind `lamp` and a number below 64              |
| What is no box, such as a bend | `forms`: your own points and triangles. `packages/cards/src/draw/round.ts`  |
| Chunky pixels                  | `look.pixels`: the size of a pixel, how many steps a colour has, dark lines |
| Another camera in one picture  | `stage.draw({ ...scene, camera })`                                          |
| Where a point is on the screen | `stage.camera.onScreen(point)`                                              |
| Hits, and little tunes         | `createDesk({ voices })`, with `hits` and `notes`                           |
| A sound of your own            | A voice that is a function and gives samples, as in `packages/cards`        |

## Your own things

They are drawn twice: `shade` for the sun, which gives the shadows, and `draw` for the
player, after the machine and before the signs. `lay(program)` starts one of your programs
with everything it needs: the camera, and in `draw` also the light.

- A fragment shader starts with `HEAD` and has `LIGHT` in it. Then
  `screen(lit(colour, place, normal, shine))` gives what a screen shows.
- Take `SHADE_FRAGMENT` for the program in `shade`.
- `many` draws one shape in many places. Its own pictures go in texture 1 and higher.
- The function is called again when a phone took the graphics card away: make everything
  that lives there in it.

`packages/chip-pusher/src/draw/drawer.ts` is the example.

## Good to know

- Centimetres. y is up, z comes to the player.
- The canvas has to be new for every `createStage`: `dispose()` gives the graphics card
  back, and that canvas stays empty.
- A sound that fails is a silence, never a broken game. A browser only lets sound begin
  at a tap: call `tap()` on every one.
