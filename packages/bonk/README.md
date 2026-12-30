# Bonk

Policemen who climb out of nine holes, and a soft hammer that comes down on them. Rules, movement, drawing
and sound, for Bonk a Cop as its own game and for the hammer game in Crime or Die. Drawn on
`@games/stage`. No image files, no sound files and no physics engine: all of it is movement.

It knows **no records, no goals and no wallet.** A game adds those, and it says how the machine looks.

| File                              | What                                                                     | Pure |
| --------------------------------- | ------------------------------------------------------------------------ | ---- |
| `round.ts`                        | One round: who comes, what a hammer does, points, the big one, a lesson  | Yes  |
| `bot.ts`                          | Somebody who plays with the eyes and thumbs of a person, to measure with | Yes  |
| `feel.ts`                         | How a bonk feels, in numbers                                             | Yes  |
| `motion.ts`                       | From the rules to where everything is, and which hole a finger means     | Yes  |
| `draw/hammers.ts`, `draw/hats.ts` | 24 hammers with their own feel and sound, and 22 hats: half in `odd-*`   | Yes  |
| `draw/toppings.ts`                | What can stand on top of a machine: a siren, a crown                     | Yes  |
| `draw/machine.ts`, `draw/toys.ts` | The machine out of boxes and rings, and who stands in it                 | Yes  |
| `draw/drawer.ts`                  | Puts it on the stage                                                     | No   |
| `sound.ts`                        | Every hit, the nurse, the siren                                          | No   |
| `words.ts`                        | What it says about what happened, and how that feels in your hand        | Yes  |
| `run.ts`                          | A machine that runs: the steps, the pictures, the sound and the taps     | No   |
| `page.ts`                         | Points, hearts, an arrow and words over it, straight into the page       | No   |

## Use it

```ts
const bonk = createBonk(box, {
  look, // paint and light: see `BonkLook`
  dress: { hammer: hammerOf("rubber"), hat: "cap" },
  bulbs: (round) => round.points / best,
  happened: (round, told) => {}, // after every step and every tap: count goals, look for a record
  over: (round) => {},
  pictured: meters.moment, // `createMeters`, or something of your own
  said: meters.word,
});
bonk.resize({ width, height, top: 40 });
bonk.begins(seed); // until then the computer plays, to have something to look at
bonk.tap(x, y); // a finger. Or `bonk(hole)` and `slam()` for keys
bonk.dispose();
```

Both games do it like this: `games/bonk-a-cop/src/play.ts`, and `designer/bonk/Bonk.tsx` in Crime or Die. It
throws without WebGL 2.

**A tap counts from when it came.** `run.ts` first goes on to that very moment, then hits, and tells the picture
and the sound at once: a sound may come at most 70 ms after a tap.

## Good to know

- Centimetres and seconds. y is up, z comes to the player. Hole 0 is at the bottom left, as on a block of
  numbers.
- **It counts from the tap.** The hammer needs 45 to 70 ms after it, and a phone some more. So a head that
  you hit stands still from the tap on, and looks up.
- **The sound starts at the tap too,** not when the hammer is down: a phone needs that time to bring it out.
- **A phone plays nothing below about 350 hertz.** A deep thud has to have something higher in it.
- **A head is two things.** He looks up at you, and his uniform hangs straight down, or it comes out through
  the deck.
- **The same seed is only the same round as long as the dice fall as often.** Whatever happens on the machine,
  every newcomer takes four throws.
- **A new hammer** is a shape, a feel and a height: `high` has to be how high its head really is, or it hangs
  in the air above who it hits. A test looks at that. With a `bit` something of its own flies around besides
  stars: feathers, crumbs, notes.
- **A new hat** has the dark `inside` when it is hollow: it flies, and then you see it from below.
- **Every voice is made at the first tap,** all of them at once. A long one with many tones takes 30 ms there
  on a fast computer: let every sample follow from the two before it then, as `dong` does.
- **None of the hammers is better.** Then a record stays a record.
