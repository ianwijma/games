# Chip pusher

A coin pusher where every chip is really there: physics, drawing and sound, for
every game that wants one. The coin pusher game and the machine in Crime or Die
use it.

It knows **no rules and no money**. It says what happened ("this piece went over
the front"), and the game decides what that is worth. It takes no dependencies.

## Use it

```ts
import { canPlay, createDrawer, createMotion, createSound, loadEngine } from "@games/chip-pusher";

if (!canPlay()) return sayThatTheBrowserIsTooOld(); // iPhones before iOS 16.4
const engine = await loadEngine(); // 65 KB, the first time only

const table = engine.openPlayed({ seed, chips: tags, cards: cardTags, tray: true });
const drawer = createDrawer(canvas, look, table.facts);
const motion = createMotion();
const sound = createSound();

// 60 times a second, always. Run more steps, never longer ones.
table.step();
motion.keep(table);
sound.hits(table.knocks);
for (const piece of table.fallen) {
  // piece.what: "front" is won, "side" is lost. piece.tag is your own number for it.
}

// For every picture: `part` is how far we are between the last two steps.
drawer.draw({ ...motion.between(part), slotX, next: tagOfTheNextChip });
```

`games/coin-pusher/src/play.ts` is the whole of it in 200 lines.

| You want                        | Call                                                                                    |
| ------------------------------- | --------------------------------------------------------------------------------------- |
| A new table, already in balance | `engine.openPlayed({ seed, chips, cards, tray })`: about 520 chips and 3 cards          |
| A table of another size         | `engine.open({ seed, size, chips, cards, tray })`: takes a hundred chips before it pays |
| A chip in                       | `table.drop(x, tag)`, x from `-facts.halfWidth + 2` to `facts.halfWidth - 2`            |
| A card on the pile              | `table.deal({ x, z, turn, faceDown, tag })`                                             |
| Towers                          | `table.towers({ count, layers, how, tags })`                                            |
| Keep it                         | `table.save()` gives bytes (15 a piece), `engine.load(bytes)` a table, or null          |
| The slot under a finger         | `drawer.slotUnder(x, y)`                                                                |

Good to know:

- **A tag is yours**: a whole number up to 65,535. The value of a chip, which
  prize a card is, anything. It comes back in `fallen` and in a save.
- **`load` can give null**: another version, or broken bytes. Open a new table.
- **The same seed and the same calls give the same table**, to the last bit.
- **Without `tray`** what you win falls out of sight. With it, the last 110 pieces
  lie in front of the machine.
- **A table pays about 88%** in front, 92% when you always aim at the middle. The
  rest falls at the side. `check pays` measures it.
- **How many chips it holds depends on how fast they come**: about 750 at six a
  second, about 450 at four.

## The look

A game passes in a `Look` (`src/draw/look.ts`): the boxes of the machine and what
they are made of, what is printed on them, the faces of the chips and cards, the
light and the camera. `games/coin-pusher/src/look.ts` is the table of the site.

- Faces are painted on a canvas: a chip in a circle with radius 1, a card in
  millimetres. No image files. A prize on a card is another painting.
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
