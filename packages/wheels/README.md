# Wheels

Things that turn: a roulette wheel with its ball, later the drums of the slot machine and the money
wheel. How they look on `@games/stage`, how they move and how they sound. No image files, no sound
files.

It knows **no bets, no clock and no wallet**, and it decides nothing about looks: a game passes those in.

| Part                | What                                                                       | Pure | Who             |
| ------------------- | -------------------------------------------------------------------------- | ---- | --------------- |
| `draw/`             | Shapes that go around an axis, with a picture and lights around them       | No   | Shared          |
| `turn/`             | A thing that turns and stops exactly on a drawn place. Not there yet       | Yes  | Shared          |
| `roulette/bowl.ts`  | The order of the numbers, and the sizes. The ball and the drawing use both | Yes  | Roulette        |
| `roulette/ball.ts`  | A real ball that falls: one ball, round things, 3 KB                       | Yes  | Roulette        |
| `roulette/spin.ts`  | A whole spin that ends in the number that was drawn                        | Yes  | Roulette        |
| `roulette/sound.ts` | Five hits and a ball that rolls, after a recording of a real one           | Yes  | Roulette        |
| `slots/`            | Not there yet                                                              |      | Slot machine    |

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

## Good to know

- Centimetres and seconds. x to the right, y up, z to the player. An angle grows clockwise, seen from above.
- The numbers turn the other way than the ball: `turn` is less than 0.
- **Changing a number in `FEEL` or `bowl.ts` changes every spin.** The comments say what real balls were
  measured to do. Let some thousands of them fall before and after.
