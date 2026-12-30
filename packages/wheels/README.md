# Wheels

Things that turn: a roulette wheel with its ball, later the drums of the slot machine and the money
wheel. How they look on `@games/stage`, how they move and how they sound. No image files, no sound
files.

It knows **no clock and no wallet**, and it decides nothing about looks: a game passes those in.

| Part                | What                                                                       | Pure | Who          |
| ------------------- | -------------------------------------------------------------------------- | ---- | ------------ |
| `table/`            | A whole roulette table: `@games/wheels/table`, see [below](#a-table)       |      | Roulette     |
| `roulette/bets.ts`  | Every field there is, and what it is worth. The house keeps nothing        | Yes  | Roulette     |
| `draw/`             | Shapes that go around an axis, with a picture and lights around them       | No   | Shared       |
| `turn/`             | A thing that turns and stops exactly on a drawn place. Not there yet       | Yes  | Shared       |
| `roulette/bowl.ts`  | The order of the numbers, and the sizes. The ball and the drawing use both | Yes  | Roulette     |
| `roulette/ball.ts`  | A real ball that falls: one ball, round things, 3 KB                       | Yes  | Roulette     |
| `roulette/spin.ts`  | A whole spin that ends in the number that was drawn                        | Yes  | Roulette     |
| `roulette/sound.ts` | Five hits and a ball that rolls, after a recording of a real one           | Yes  | Roulette     |
| `slots/`            | Not there yet                                                              |      | Slot machine |

The slot machine writes the first version of `turn/`: the wheel of roulette never stops, so it does not
need it.

## A spin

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

## Good to know

- Centimetres and seconds. x to the right, y up, z to the player. An angle grows clockwise, seen from above.
- The numbers turn the other way than the ball: `turn` is less than 0.
- **Changing a number in `FEEL` or `bowl.ts` changes every spin.** The comments say what real balls were
  measured to do. Let some thousands of them fall before and after.
