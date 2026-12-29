# Chip pusher

A coin pusher where every chip is really there: physics, drawing and sound, for
every game that wants one. The coin pusher game and the machine in Crime or Die
use it.

It knows **no rules and no money**. It says what happened ("this piece went over
the front"), and the game decides what that is worth. The machine itself, its light
and the sound come from [`@games/stage`](../stage/README.md); the chips, the cards and
the physics are here.

## Use it

```ts
import { canPlay, createDrawer, createMotion, createSound, loadEngine } from "@games/chip-pusher";

if (!canPlay()) return sayThatTheBrowserIsTooOld(); // iPhones before iOS 16.4
const engine = await loadEngine(); // 115 KB, the first time only

const kit = { tray: true, pins: 5, dispensers: ["left", "right"] }; // the parts you want
const table = engine.openPlayed({ seed, chips: tags, cards: cardTags, kit });
const drawer = createDrawer(canvas, look, table.facts);
const motion = createMotion();
const sound = createSound();

// 60 times a second, always. Run more steps, never longer ones.
table.step();
motion.keep(table);
sound.hits(table.knocks);
for (const piece of table.fallen) {
  // piece.what: "front" is won, "side" is lost. piece.tag is your own number for it.
  // piece.kind: "chip", "card", or the number of a prize.
}

// For every picture: `part` is how far we are between the last two steps.
drawer.draw({ ...motion.between(part), slotX, next: tagOfTheNextChip, lamps });
```

`games/coin-pusher/src/play.ts` is the whole of it in 300 lines.

| You want                        | Call                                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------------- |
| A new table, already in balance | `engine.openPlayed({ seed, chips, cards, kit })`: 720 chips (500 with sizes), 3 cards  |
| A table of another size         | `engine.open({ seed, size, chips, cards, kit })`: takes a hundred chips before it pays |
| A chip in                       | `table.drop(x, tag)`, x from `-facts.halfWidth + 2` to `facts.halfWidth - 2`           |
| Something from the side         | `table.dispense({ from: "left", kind, tag, faceDown })`                                |
| Where a chip left the pins      | `table.through` after every step                                                       |
| A card from nowhere             | `table.deal({ x, z, turn, faceDown, tag })`                                            |
| A tower out of the table        | `table.raise({ tags, top: { kind, tag } })`, and `table.rising` until it is up         |
| Towers at once                  | `table.towers({ count, layers, how, tags })`: what lay there is `taken`                |
| No loss at the sides            | `table.flaps = true`: boards close the gaps, until you make it false                   |
| Keep it                         | `table.save()` gives bytes (15 a piece), `engine.load(bytes, { kit })` a table or null |
| The slot under a finger         | `drawer.slotUnder(x, y)`                                                               |

## The parts of a machine

A machine is a table, a moving shelf and a slot. Everything else is a part that you
ask for in the `kit`. What you leave out is not there: it takes no time, `facts` has
no measures of it, and nobody draws it.

| Part         | In the kit                          | What it does                                                                                 |
| ------------ | ----------------------------------- | -------------------------------------------------------------------------------------------- |
| `tray`       | `true`                              | In front, where what you win falls down in sight                                             |
| `pins`       | rows, 1 to 8                        | A chip bounces down a leaning board. Nobody can say where it lands                           |
| `dispensers` | `["left", "right"]`                 | A pile beside the table, so it hides nothing. `dispense` throws in a card, a chip or a prize |
| `prizes`     | `[{ width, long, height, weight }]` | Up to seven kinds of things in your own size. A prize is its number in this list             |
| `chips`      | `{ wide, of }`                      | Chips of other sizes beside the usual one of 24 mm. `of(tag)` says which size a tag has      |
| `lift`       | `true`                              | A round place in the table where a tower comes up, with all that lies there on its head      |
| `flaps`      | `true`                              | Boards in the side walls that close the gaps for a while                                     |

- **The save does not know the kit.** Give a machine a new part, and the games that
  people have going on just go on with it. Only a prize that is gone breaks a save.
- **A chip keeps its size**, also in a save. Give a game chip sizes, and what lies on the
  tables of its players stays as it is: only new chips have another size.
- **When something is dispensed is up to the game**, as is what lights a lamp. The
  machine only says what happened.
- **A prize up to 1 cm thick is flat**, with round edges as a card. **What is thicker is a
  box** with straight sides, up to 3.5 cm: it tips over, leans, and can lie on every
  side. Tried and measured with a small crate of 4 by 6 by 3 cm, 40 grams.
- `check pins`, `check dispense`, `check crates`, `check lift` and `check flaps` hold the
  parts against what they promise.

### Chip sizes

```ts
import { SIZES } from "@games/chip-pusher";

const kit = {
  pins: SIZES.rows, // 4: wide chips need wide ways between the pins
  // A tag is worth 1, 5, 25, 100 or 500 here. The second one is the usual chip: size 0.
  chips: { wide: SIZES.wide, of: (tag) => [1, 0, 2, 3, 4][tag] ?? 0 },
};
```

- **`SIZES` has a played table**: 20, 24, 28, 33 and 39 mm, and of every 18 chips there are
  6, 6, 3, 2 and 1. For another mix or other sizes, make a table of your own and give it to
  `openPlayed({ from })`. How to: the first lines of `engine/src/bin/played.rs`.
- **The pins stand as far apart as the widest chip needs.** So a player can guess a little
  better where one lands. Give `slot` when the widest ones never go through the slot.
- **Every chip has the same shape**: a wide one is thicker as well. Tried with all of them equally
  thick: wide ones then lock into the pile, nothing falls for 40 chips, and then 87 at once.

### Towers

- **Every ring is as wide as the others**, with as many chips as fit: three of 39 mm, up to
  seven of 20 mm. The wide ones lie at the bottom, whatever the order of your tags.
- It is up in 2 to 4 seconds. Stop the shelf meanwhile (`table.moving = false`): it looks
  better, and the shelf pushes nothing against it.
- **All of a tower goes over the front**, in play nothing of it was lost at the sides. So its
  chips pay 100%, and not what the table pays: think of that when a chip is worth something.
- What stands on it is any `prize` or a card. Tried with a box of 4 by 4 by 3 cm.
- Up to 210 chips. Higher crooked towers do not stand.

To add a part: a file in `engine/src/parts/` (its `mod.rs` says how), a line in `Kit`
and in `facts` (`web.rs` and `engine.ts`), a check, and a function in the look of the
games that want it.

## Good to know

- **A tag is yours**: a whole number up to 65,535. The value of a chip, which
  prize a card is, anything. It comes back in `fallen` and in a save.
- **`load` can give null**: another version, or broken bytes. Open a new table.
- **The same seed and the same calls give the same table**, to the last bit.
- **The tray shows the last 110 pieces.** Older ones are taken out from under them.
- **A table with pins pays 85 to 87%** in front, wherever you aim. The rest falls at
  the side. `check pays` measures it. Without pins it was 88%, and 92% when you always
  aim at the middle.
- **How many chips it holds depends on how fast they come**: about 750 at six a
  second, about 450 at four.
- **With `SIZES` a table pays 84%**, and it holds more at a held button: it fills up from 500 to
  about 900 chips. So whoever taps gets 86 of every 100 chips back, and whoever holds the button gets
  about 55 for the first 400. Measure that before a chip is worth something.
- **A new table gives nothing away**: nothing falls until somebody drops something, and
  the first win comes after about a dozen chips. `check start` keeps it so.

## The look

A game passes in a `Look` (`src/draw/look.ts`): the boxes of the machine and what
they are made of, what is printed on them, the faces of the chips, cards and prizes,
the light and the camera. `games/coin-pusher/src/look.ts` is the table of the site,
and `cabinet.ts` beside it draws every part.

- **Lamps**: give a box a material of the kind `lamp` with a number below 64, and
  `scene.lamps` says how much each of them is on.
- **Leaning things**: make a box upright and give it a `turn`, as the pin board and
  the dispensers have.
- **What moves by itself**: a part with `moves: "shelf"`, `"slot"` or `"flaps"` goes along.
  The boards at the sides are for you to draw: `facts.flaps` has their measures.
- **Nothing shows where a tower comes up**, unless you draw it: `facts.lift` has the place.
  A sign that `faces: "up"` just above the table does it.
- **What stands in a dispenser** is `look.pile(side)`: cards by default, or so many of
  a prize. There is room for about 1.3 cm. A box does not fit in that pile: give it
  `null` or cards, and the box is there from the moment that it is thrown.
- Faces are painted on a canvas: a chip in a circle with radius 1, a card in
  millimetres. No image files. A prize on a card is another painting. A box also has
  `sides`: one painting for its long sides and one for its short ones.
- `pixels` makes chunky pixels: the size of a pixel, how many steps a colour has
  (with a checker in between), and dark lines around everything.
- `drawer.repaint("name")` paints one sign again, such as a number that changed.
- For coins that ring, `createSound({ voice: COINS })`.
- The canvas has to be new for every `createDrawer`: `dispose()` gives the
  graphics card back, and that canvas stays empty.

## Change the physics

The engine is Rust, in [`engine/`](engine/README.md). The compiled file
`src/engine.wasm` is in git, so nobody needs Rust to work on a game. After a
change there, run `engine/build.sh` and commit the file: CI builds it again and
fails when it is another one.
