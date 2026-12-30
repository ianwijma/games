# Wheels

Things that turn: the drums of a slot machine, a roulette wheel, later the money wheel. How they look on
`@games/stage`, how they move and how they sound. No image files, no sound files.

It knows **no bets, no clock and no wallet**, and it decides nothing about looks: a game passes those in.

| Part          | What                                                                 | Pure           | Who          |
| ------------- | -------------------------------------------------------------------- | -------------- | ------------ |
| `draw/`       | Shapes that go around an axis, with a picture and lights around them | No             | Shared       |
| `turn/`       | A thing that turns and stops exactly on a drawn place, or at a tap   | Yes            | Shared       |
| `slots/`      | Drums, a heavy lever, coins in a tray, their sounds and tunes        | All but `draw` | Slot machine |
| `slots/card/` | A machine as data, the rules of a card, the jackpot and the advice   | Yes            | Slot machine |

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
| Coins from above, for a jackpot        | `coins.rain(count, now, height, seconds)`, with `jackpotTune()`     |
| Something of the page on a drum        | `drawer.onScreen([size.drumX(drum), size.rowY(1), 0])`              |
| Other signs on the drums while it runs | `drawer.repaintPaper()`                                             |
| What there is to hear                  | `drumHits`, `leverHits`, `coinHits`, `humOf`, and `createTunes`     |

`games/slot-machine/src/play.ts` is the whole of it.

- **Nobody decides here where a drum stops.** The game draws that first.
- **There is no physics.** Coins know where they will lie before they fall.
- **`look.parts` draws the machine** around the window: `size` says where everything is.

## Another machine

A machine is data (`Machine` in `slots/card/machine.ts`), so one casino can have fruit and the next one
getaway cars. The rules and the advice take any of them:

```ts
const machine: Machine = {
  signs: [{ id: "donut", name: "donut" } /* ... */],
  joker: 6, // or null
  strips: [[0, 1, 2 /* ... */]], // the signs around every drum
  tasks: [
    { id: "chase", says: "Chase", level: "gold", shows, need: { at: [2, null, null, null, 4] } },
  ],
  pays: { easy: 5, middle: 10, hard: 20, gold: 50 },
  line: 25,
  full: 100,
  jackpot: { says: "5 safes", shows, need: { some: 5, of: 5 }, starts: 400, grows: 3 }, // or null
};
expect(problemsOf(machine)).toEqual([]); // in a test
```

- **`problemsOf` says what is wrong with it,** in words. The level of a task has to go with its chance, and
  nobody guesses that right: the first try of the second machine had five of them wrong.
- **A `need`** is so many of a sign, so many alike, pairs, all different, a mirror, certain signs on certain
  drums, or none of some.
- **Say why something is ready.** With a joker nobody sees that by themselves, and then the machine looks
  broken. `madeOf` tells drum by drum which sign counts as what, `jokerHelps` which joker to point at.
- **The jackpot pays by itself,** on top of the card. Its pot is in `Records`, and grows with `grown`.
- How it looks is up to the game: `games/slot-machine/src/kind.ts`, with two of them in `machines/`.

## Good to know

- Centimetres and seconds. x to the right, y up, z to the player. The line is at y = 0.
- All copies of one shape in `draw/` share one picture.
