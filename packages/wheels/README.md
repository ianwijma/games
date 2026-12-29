# Wheels

Things that turn: the drums of a slot machine, a roulette wheel, later the money wheel. How they look on
`@games/stage`, how they move and how they sound. No image files, no sound files.

It knows **no bets, no clock and no wallet**, and it decides nothing about looks: a game passes those in.

| Part     | What                                                                 | Pure           | Who          |
| -------- | -------------------------------------------------------------------- | -------------- | ------------ |
| `draw/`  | Shapes that go around an axis, with a picture and lights around them | No             | Shared       |
| `turn/`  | A thing that turns and stops exactly on a drawn place, or at a tap   | Yes            | Shared       |
| `slots/` | Drums, a heavy lever, coins in a tray, their sounds and tunes        | All but `draw` | Slot machine |

The slot machine has an entry of its own, `@games/wheels/slots`, so a page with drums loads nothing else.

## A turn

```ts
const it = aimed(from, { since, at, place, size, speed }); // it was drawn before where it stops
turnedAt(it, now); // where it is, in places: signs on a drum
endOf(it); // where it ends
```

- **It is a function of time,** so a slow phone sees the same with fewer pictures.
- **It comes out exactly:** its speed is changed a little, and never its end.
- **`tapped`** locks on what the player saw on the line, and goes back a bit for it.

## A slot machine

```ts
const drawer = createSlotDrawer(canvas, { drums: 5, places: 16, wide, high, gap }, look);
const drums = createDrums(places, 16);
const lever = createLever();
const coins = createCoins(drawer.size.tray, luck);

// For every picture:
if (lever.step(seconds, mayPull).pulled) drums.turn([4, null, 9, null, 0], now, { luck }); // null: held
const { locked, ticks, speed, rest } = drums.look(now);
drawer.draw({ drums: views, dim, lever: lever.at, coins: coins.stands(now), lamps });
```

| You want                               | Call                                                                |
| -------------------------------------- | ------------------------------------------------------------------- |
| The lever under a finger               | `lever.hold(pixels)` and `lever.letGo()`                            |
| A button that pulls it                 | `lever.pull()`                                                      |
| A drum one place on or back            | `drums.nudge(drum, 1, now)`                                         |
| Coins                                  | `coins.spit(count, now)`: the seconds until the last one lies still |
| Something of the page on a drum        | `drawer.onScreen([size.drumX(drum), size.rowY(1), 0])`              |
| Other signs on the drums while it runs | `drawer.repaintPaper()`                                             |
| What there is to hear                  | `drumHits`, `leverHits`, `coinHits`, `humOf`, and `createTunes`     |

`games/slot-machine/src/play.ts` is the whole of it.

- **Nobody decides here where a drum stops.** The game draws that first.
- **There is no physics.** Coins know where they will lie before they fall.
- **`look.parts` draws the machine** around the window: `size` says where everything is.

## Good to know

- Centimetres and seconds. x to the right, y up, z to the player. The line is at y = 0.
- All copies of one shape in `draw/` share one picture.
