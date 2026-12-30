# Tumble

Loose things with flat sides that fall, bounce, tumble and stack: physics for every game that
wants them. Two dice and three dice use it, and Uncanny for its tin cans, on the site and in Crime or Die.

The engine knows **no rules, no money and no table**. A game says what stands still, what is loose, and
what they are made of. It hears what hit what, and how hard. A [whole dice table](#a-dice-table) has
entries of its own.

## Use it

```ts
import { canPlay, loadEngine, POSE } from "@games/tumble";

if (!canPlay()) return sayThatTheBrowserIsTooOld(); // iPhones before iOS 16.4
const engine = await loadEngine(); // about 44 KB, the first time only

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

## A dice table

The one on the site and those in the casinos of Crime or Die are the same table with another cloth.

| Entry                 | What is in it                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------- |
| `@games/tumble/craps` | The bets and what a throw does with them, and how much a bet grows. All of it is fair. Pure |
| `@games/tumble/table` | `createDicePlay`: the dice in your hand and in the air, the chips, the camera, the sounds   |

```ts
import { createDicePlay } from "@games/tumble/table";

const play = createDicePlay(canvas, engine, {
  ...{ own: seat, table, fields, shots, below, calm },
  look: (cloth) => ({ stage, dice, scenery: scenery(cloth) }), // with two signs: "cloth" and "puck"
  ...{ blank, clothOf, chipsOf, lost, puckAt, dye }, // what a view of your game puts on the table
});
play.see(view); // every time that the host says something new
play.hud; // what the page may show by now: while dice fly it is how it was before them
```

A view needs `phase`, `thrower`, `thrown` and `roll`: see `DiceView`. What is printed on the cloth, and where
the chips lie, is for the game to say: `cloth.ts` and `print.ts` in `games/two-dice`, and `designer/dice/` in
`games/crime-or-die`.

## Dice under a dome

A dish with a dome of dull glass or metal. Somebody shakes it, the dice lie there and nobody knows what they
show, and then it goes up die by die. The one on the site and those in the casinos of Crime or Die are the same.

| Entry                 | What                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `@games/tumble/sicbo` | What three dice are worth, before and after every die, and how somebody lies about them. Pure                     |
| `@games/tumble/dome`  | `createDomePlay`: a whole table with a dome on one page, with your thumb, the camera and the sounds. Or its parts |

```ts
import { createDomePlay } from "@games/tumble/dome";

const play = createDomePlay<View>(canvas, engine, {
  own: seat,
  kind,
  look,
  shots,
  below,
  calm,
  tune,
});
play.see(view); // everything the host says. It is shown one thing after the other
play.hands({ shake, hold, lift }); // what your thumb did, for the host
play.grab(x, y, time); // and drag, and release. Or play.itself(), for a button
play.hud; // what the screen around it may know by now: never more than what you can see
```

A view needs what is in `DomeView`. For a table of another kind there are the parts:

```ts
import { bumpOf, createDome, createDomeShow, DOME_VOICES, rattleOf } from "@games/tumble/dome";

const show = createDomeShow(engine, { eye: () => camera.eye }); // the eye decides which die is seen first
show.shake(true); // a thumb has it: show.move(right, up) in every picture, and show.letGo()
show.opens(1, true); // the next die may come to light. A thumb drags it open with show.lift(part)
show.light([5]); // and this is what it shows. Until now the page does not have to know it

const { rattles, bumps } = show.step(dt); // in every picture, for rattleOf and bumpOf
dome.set({ dice: show.dice, dish: show.dish, dome: show.dome, kind: "glass" }); // from createDome(gl, look)
```

- **A die without eyes is only a dark shape.** It gets them with `light`, so ask for a number when somebody
  takes hold of the dome, and not before. Nothing that a page draws or plays can give it away then.
- **The dish turns a bit after every shake,** so that the dice come to light one by one, from the front.
- **`slidesOut` puts one of them beside the dish,** for all to see. `shake(hand, true)` leaves it there.
- **Every page shakes its own dice.** They lie in another place for everybody, and show the same.
- **The walls of the engine stand still,** so all of it is worked out as seen from inside the dome.
- A die goes at most 3.3 m/s in there. Faster ones end up in each other, and stay stuck.

## Cans

```ts
const TIN = { round: 0.3, hollow: true, grip: 0.35, bounce: 0.3, rolls: 0.012 };
const can = world.can({ ...TIN, wide: 6.6, high: 11.5, weight: 15, at: [0, 5.75, 0] }); // a drink can
const ball = world.ball({
  radius: 4,
  weight: 120,
  grip: 0.5,
  bounce: 0.35,
  rolls: 0.02,
  at: [0, 16, 200],
});
world.kick(ball, [0, 90, -1250], [-14, 0, 0]);

const far = world.line(can, eye, way); // under a finger or before a gun? Then it is so many cm away
world.push(can, [0, 9, 3.3], [0, 0, -15000]); // a shot at that place
```

- **A can is really round:** it rolls on its side and spins on its rim. `hollow` puts all of its weight in
  its skin, so it turns as an empty can does.
- **Give it a little `rolls`,** or it rolls on for ever.
- **A tower stands until something hits it,** also a plank of 500 g on cans of 15 g.
- **A ball may go 90 km/h.** It never goes through a can, and what just misses really misses.

## A whole stall

`@games/tumble/cans` is Uncanny without its rules: shelves, balls and guns, how it looks, sounds and moves.

```ts
import {
  createAim,
  createGallery,
  fire,
  KINDS,
  layoutOf,
  lookOf,
  SHELVES,
} from "@games/tumble/cans";

const shelf = SHELVES[0]; // thirty of them, and each can be cleared with `best` balls
const gallery = createGallery(canvas, engine, {
  look: lookOf(shelf.place.id),
  layout: layoutOf(shelf),
  ready: () => ({ tool: "leather", many: turns.turns }), // what lies on the counter
  stepped: (before) => {}, // after every step: gallery.stall.left says how many still stand
});
const aim = createAim(area, ring, {
  middle: gallery.middle,
  fire: (x, y) => fire(turns, KINDS.leather) && gallery.fire("leather", x, y),
  live: () => true,
});
```

- **It knows no turns, no stars and no money.** Whoever uses it says when somebody may throw, and what it means
  that a shelf is empty: see `games/uncanny/src/play.ts` for stars, and `designer/cans/play.ts` in Crime or Die
  for points.
- **Another place is another `createGallery`,** on a canvas of its own. Another shelf in the same place is `open`.
- **`pixels` in the look** makes big pixels of it, as in every game on `@games/stage`.

## Good to know

- **The same calls give the same end**, to the last bit, in Chrome, Firefox and WebKit, on an iPhone
  and on a computer. So friends can see the same dice from one small message. Take care of what you
  put in: `Math.sin` is not the same everywhere.
- **Things may not begin inside each other.**
- **`engine.open(4)` looks four times as often** at the same movement, for slow motion. With a fast ball or
  can it ends in another way than `engine.open(1)`.
- How it is made, and what to do before you change it: [engine/README.md](engine/README.md).
