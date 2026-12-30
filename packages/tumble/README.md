# Tumble

Loose things with flat sides that fall, bounce, tumble and stack: physics for every game that
wants them. Two dice use it, and Crime or Die. Tin cans come next.

It knows **no rules, no money and no table**. A game says what stands still, what is loose, and
what they are made of. It hears what hit what, and how hard.

## Use it

```ts
import { canPlay, loadEngine, POSE } from "@games/tumble";

if (!canPlay()) return sayThatTheBrowserIsTooOld(); // iPhones before iOS 16.4
const engine = await loadEngine(); // about 30 KB, the first time only

const world = engine.open(); // the one before it is gone
world.still({ at: [0, -5, 0], size: [40, 10, 40], grip: 0.4, bounce: 0.45 });
const die = world.block({ at, turn, size: [1.9, 1.9, 1.9], round: 0.12, weight: 8.2, grip: 0.25, bounce: 0.4 });
world.kick(die, [0, 20, -250], [-24, 3, 5]);

// 60 times a second. Run more pictures, never longer ones.
world.frame();
for (const { speed, at, thing, other } of world.knocks) sound.hit(speed, at);
const poses = world.poses(); // POSE numbers for every thing
```

## Dice

```ts
import { createDice, createDiceShow, DICE_VOICES, heardOf } from "@games/tumble";

const show = createDiceShow(engine); // two dice on a table of 22 by 38 cm
show.take([x, 6, z]); // a thumb has them, in every picture. null: a hand that shakes by itself
const thrown = show.offer({ aside: 0.1, speed: 260 }); // this goes to the other pages
show.go(thrown, null); // it flies at once
show.tell([4, 2]); // and gets its numbers as soon as they are drawn

const hits = show.step(dt); // in every picture
desk.hits((room) => heardOf(hits).slice(0, room));
dice.set(show.dice); // from createDice(gl, DIE.size, look), in the `things` of a stage
```

- **The number is drawn first, and nobody steers the dice.** A throw is worked out in one go, about a
  millisecond. Then the drawn numbers go to the sides that end on top. A die is the same on all sides, so it
  moves exactly as before.
- **You cannot see that.** In the first tenth of a second in the air a die turns a bit more or less, until its
  numbers sit right. `offer` looks at six throws and takes the one in which the dice already lie almost as
  they do in the hand.
- **The numbers may come late.** The dice slow down, and never come to rest without them.
- **A throw does not count when a die leans on something or lies on the other one,** as in a casino. Then it
  is the next one that is just as good, and every page finds the same.
- **Never send the numbers before nobody can bet any more,** and show nothing before `show.state` is `lies`.
- `readThrown` checks what comes from another page.

## Good to know

- **The same calls give the same end**, to the last bit, in Chrome, Firefox and WebKit, on an iPhone
  and on a computer. So friends can see the same dice from one small message. Take care of what you
  put in: `Math.sin` is not the same everywhere.
- **Things may not begin inside each other.**
- **`engine.open(4)` looks four times as often** at the same movement, for slow motion.
- How it is made, and what to do before you change it: [engine/README.md](engine/README.md).
