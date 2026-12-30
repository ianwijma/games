# Wheels

Things that turn: a roulette wheel with its ball, the drums of a slot machine, a big wheel with pegs. How
they look on `@games/stage`, how they move and how they sound. No image files, no sound files.

It knows **no clock and no wallet**, and it decides nothing about looks: a game passes those in.

| Part                | What                                                                       | Pure           | Who          |
| ------------------- | -------------------------------------------------------------------------- | -------------- | ------------ |
| `draw/`             | Shapes that go around an axis, with a picture and lights around them       | No             | Shared       |
| `turn/`             | A thing that turns and stops exactly on a drawn place, or at a tap         | Yes            | Shared       |
| `roulette/bowl.ts`  | The order of the numbers, and the sizes. The ball and the drawing use both | Yes            | Roulette     |
| `roulette/ball.ts`  | A real ball that falls: one ball, round things, 3 KB                       | Yes            | Roulette     |
| `roulette/spin.ts`  | A whole spin that ends in the number that was drawn                        | Yes            | Roulette     |
| `roulette/sound.ts` | Five hits and a ball that rolls, after a recording of a real one           | Yes            | Roulette     |
| `roulette/bets.ts`  | Every field there is, and what it is worth. The house keeps nothing        | Yes            | Roulette     |
| `table/`            | A whole roulette table: `@games/wheels/table`, see [below](#a-table)       | All but `play` | Roulette     |
| `slots/`            | Drums, a heavy lever, coins in a tray, their sounds and tunes              | All but `draw` | Slot machine |
| `slots/card/`       | A machine as data, the rules of a card, the jackpot and the advice         | Yes            | Slot machine |
| `slots/machines/`   | Four machines: Fruit, Street, Heist and High society, and how they look    | All but `kind` | Slot machine |
| `upright/`          | A big wheel with pegs and a strip of leather, see [below](#a-big-wheel)    | `turn, swung`  | Money wheel  |

The slot machine and the big wheel have an entry of their own, `@games/wheels/slots` and
`@games/wheels/upright`, so a page with drums or with that wheel loads nothing else.
Roulette does not use `turn/`: its wheel never stops.

## A spin of roulette

```ts
const thrown = { angle, speed, wheel, turn }; // everybody knows this as soon as the ball rolls
const before = onlyRolls(thrown); // as long as people can bet: nobody knows where it ends
// No more bets. Only now the number is drawn, and a seed with it.
const seek = seekSpin(thrown, { number, seed, closed });
const spin = seek.look(4); // some tries in every picture, until it is not null
spin.at(seconds); // where the ball is
spin.knocks; // what it hits, when, and how hard
```

- **Nobody steers the ball.** A wheel looks the same 37 times around, so a ball that rolls a bit more or
  less easily ends in another pocket. `seekSpin` tries such balls until one falls in the number by
  itself: usually about 27 of them, 0.35 ms each.
- **They leave the rim up to 0.66 seconds earlier or later.** With much less, not every pocket is within
  reach: a real ball can be foretold a little.
- **Every page finds the same ball.** `exact.ts` only uses + - \* / and the square root, which are the same
  everywhere. `Math.sin` is not. Chrome, Firefox and WebKit gave the same bits for 60 spins, and
  a test keeps one of them.
- **A ball must not tell its number early.** Draw it after the last bet, show nothing before
  `spin.lies`, and say it only then.
- **Changing a number in `FEEL` or `bowl.ts` changes every spin.** The comments say what real balls were
  measured to do. Let some thousands of them fall before and after.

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
const show = createSlotShow(canvas, heistKind, {
  open: () => mayPull, // the lever may go over now
  pulled: () => show.turn([4, null, 9, null, 0]), // it did. null: held
  rest: () => say(what lies there), // the last drum stands still
}, { at, held, name: false, calm: () => false });
const stop = touches(finger, show, 5, (drum) => hold(drum)); // pull down anywhere, or tap a drum
```

| You want                          | Call                                                           |
| --------------------------------- | -------------------------------------------------------------- |
| A button that pulls the lever     | `show.pull()`                                                  |
| A drum one place on or back       | `show.nudge(drum, 1)`                                          |
| The lamps of what is held         | `show.hold([true, false, false, false, false])`                |
| Coins, a tune and lamps for a win | `show.pay(coins, size)`: how long it takes until the next turn |
| The jackpot                       | `show.jackpot(() => say(how much))`                            |
| Something of the page on a drum   | `show.drum(drum, row)`                                         |
| Big pixels, or only the drums     | `pixels` and `low` in the options                              |

`games/slot-machine/src/play.ts` has all of its rules on one page. In Crime or Die another device decides what
comes, see `games/crime-or-die/src/designer/slots/`. What `show.ts` is made of can be used alone too:
`createDrums`, `createLever`, `createCoins`, `createSlotDrawer` and `createSlotSound`.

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
- **How it looks** is a `Kind` (`slots/kind.ts`): colours, and a function that paints a sign. Each of the four in
  `slots/machines/` has two files, one with its rules and one with its look.
- **For real money** count in parts of what a card costs, and measure what comes back. A game that changes `pays`
  or the jackpot changes that too: Crime or Die has its own, in `casino/slots.ts`.

## A table

`createRoulettePlay` from `@games/wheels/table` shows a whole round: chips go down, the camera goes to the
wheel, the ball rolls, and the chips go to who won them, with all their sounds. The game on the site and
the casinos of Crime or Die both use it. Chips move and sound as in `@games/cards`, so only this entry
needs that package: whoever takes `@games/wheels` alone does not get it.

```ts
const play = createRoulettePlay(canvas, {
  own,
  calm,
  now,
  plan: LOW_CLOTH,
  look,
  scenery,
  shots,
  shapes,
  dye,
  pile,
});
play.see({ round, phase, bets, roll }, taps); // with every new view
play.resize(width, height, { cloth: bars, wheel: bars });
play.hud; // what the screen around it may say by now, and where every field is
```

- **Two cloths, one table.** `HIGH_CLOTH` is seen from its end, for a screen that is high. `LOW_CLOTH` is the
  same turned a quarter, seen from the seats, for a panel that is wider than high.
- **`hud` never says the number too early.** It is `null` until the ball lies still.
- **Whoever runs the table counts with `PACE`** and the same `seekSpin`. Then the money comes when the ball
  lies still on every page.

## A big wheel

```ts
const pegs = evenly(24); // or wherever you want them: a wedge is what is between two pegs
const feel = feelOf(24); // as a real heavy wheel
let stand = standIn(pegs, 0);

drag(stand, pegs, feel, { to, speed, seconds }); // a finger on it, for every picture
// It lets go. Only now the wedge is drawn, and a seed with it.
const seek = seekSwing(stand, pegs, feel, { wedge, seed });
const swing = seek.look(10); // some tries in every picture, until it is not null
stand = swing.at(seconds);
swing.ticks; // what there is to hear, and when
swing.sure; // from here on everybody can see where it ends: say nothing before this
```

- **Nobody steers it.** `seekSwing` lets real wheels go, each with an axle that turns a bit more or less
  easily, until one stops in that wedge by itself: about 30 of them, 0.3 ms each. Until it found one,
  `letGo(stand, pegs, feel)` shows the same swing: in those few pictures nobody sees a difference.
- **It never touches the last ticks,** and stops as close to the next peg as at a wheel where nothing was drawn.
- **A swing of less than a whole turn cannot reach every wedge.** Refuse it, and let it hang still.
- **A phone says where a finger is only now and then,** and often once less just before it lets go. Take its
  speed from the last 80 ms, or that one moment stops the whole wheel.
- **`slows` in `Feel` decides how long the last ticks take.** Real wheels: 1.1 and 1.2, and a light one 5.0.
- `at` is the place on the rim under the leather, in turns since ever. It grows when the wheel turns to the left.

The whole wheel on a page, with a thumb on it, its camera and its sounds:

```ts
const play = createWheelPlay(holder, {
  ...{ look, seat, calm },
  read: (view) => ({ hangs, roll, over }), // what your view says of the wheel. over: it knows how it ended
  faces: (view) => wedges, // what is on it
  paint: (ctx, wedges, pegs) => {}, // and how you paint that
  now: () => clock, // of `roll.at`
  swings: (speed, from) => send({ speed, from }), // somebody swung it on this page
});
play.see(view); // every view that you hear of
play.may = itIsYours; // only then a thumb can take it. play.swing(null): the same without a thumb
play.hud; // the newest view that tells nothing too early, for all you show around it
```

- **Show `hud.view`, and never the view itself.** One that knows where it ends waits until everybody can see it.
- **What travels is `Swung`:** from where, how hard, which wedge was drawn and a seed. `swingOf` makes the swing of
  it, the same on every page. What a page says about its hand goes through `hangsFrom` first.
- **In a small picture a swipe is short.** `flick: 2.2` lets it leave with the speed of the finger, and not only with
  that of the wheel: without it a quick flick is too soft.

## Good to know

- Centimetres and seconds. x to the right, y up, z to the player.
- All copies of one shape in `draw/` share one picture.
- Roulette: an angle grows clockwise, seen from above. The numbers turn the other way than the ball: `turn`
  is less than 0.
- A slot machine: the line is at y = 0.
