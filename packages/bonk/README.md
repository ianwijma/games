# Bonk

Heads that pop up out of nine holes, and a soft hammer that comes down on them. Rules, movement, drawing
and sound, for Bonk a Cop as its own game and for the hammer game in Crime or Die. Drawn on
`@games/stage`. No image files, no sound files and no physics engine: all of it is movement.

It knows **no records, no goals and no wallet.** A game adds those.

| File                 | What                                                                     | Pure |
| -------------------- | ------------------------------------------------------------------------ | ---- |
| `round.ts`           | One go: who looks out, what a hammer does to them, points                | Yes  |
| `climb.ts`           | They climb out slowly. Higher is worth more, and who gets out costs you  | Yes  |
| `quick.ts`           | Half a minute of little scenes, that get faster                          | Yes  |
| `beat.ts`, `tune.ts` | They jump up on the music, and every bonk is a note                      | Yes  |
| `bot.ts`             | Somebody who plays with the eyes and thumbs of a person, to measure with | Yes  |
| `feel.ts`            | How a bonk feels, in numbers. Three hammers                              | Yes  |
| `motion.ts`          | From the rules to where everything is, and which hole a finger means     | Yes  |
| `draw/`              | The machine, the toys and the hammer                                     | No   |
| `sound.ts`           | Every hit, and the small band                                            | No   |

All three ways to play are here for the grey test. What is not chosen goes out again.

## Use it

```ts
const round = newRound("climb", seed, "normal");
const motion = createMotion({ feel: FEELS.rubber });
// In every picture:
step(round); // as often as `STEP` fits in the time
motion.hear(round.told);
sound.play(round.told, feel, round.chain);
round.told = [];
motion.next(seconds);
drawer.draw(motion.scene(round));
// At a tap:
hit(round, aimedAt(round, x, y, drawer.onScreen));
```

- **Go on to now before `hit`,** and tell the picture and the sound right after it. Do not wait for the
  next picture: a sound may come at most 70 ms after a tap.
- **On the beat** the time of the round is `sound.heard()`: the music as somebody hears it, not the clock.

## Good to know

- Centimetres and seconds. y is up, z comes to the player. Hole 0 is at the bottom left, as on a block of
  numbers.
- **It counts from the tap.** The hammer needs 45 to 70 ms after it, and a phone some more. So a head that
  you hit stands still from the tap on, and looks up.
- **The sound starts at the tap too,** not when the hammer is down: a phone needs that time to bring it out.
- **A phone plays nothing below about 350 hertz.** A deep thud has to have something higher in it.
- **A head is two things.** He looks up at you, and his uniform hangs straight down, or it comes out through
  the deck.
- **Under the hammer he gets wide,** and on his way down long and thin: he has to fit through the hole.
