# Cards

A table with playing cards and chips: the rules of blackjack, how everything moves, how it looks
in 3D and how it sounds. The blackjack game uses it, and so do the casinos of Crime or Die.

It knows **no wallet and no clock**, and it decides nothing about looks: a game passes those in.
Fast poker is the next game for it.

| Part                | What                                                                    | Pure |
| ------------------- | ----------------------------------------------------------------------- | ---- |
| `cards.ts`          | Cards as numbers from 0 to 51, and the shoe they come out of            | Yes  |
| `blackjack/`        | The rules (`table`), chances (`odds`), places, and who moves when       | Yes  |
| `blackjack/play.ts` | All of it together on one page                                          | No   |
| `motion/`           | How a card and a chip move: every move is a function of time            | Yes  |
| `draw/`             | Cards that bend and chips, on `@games/stage`. Plain faces to begin with | No   |
| `sound.ts`          | Seven sounds as samples, and little tunes. No sound files               | Yes  |

## The rules

```ts
const table = openTable(RULES, random); // `ctx.random` of a game fits
sit(table, 0);
bet(table, 0, 25); // the game checks and takes the money
deal(table, RULES, random);
choose(table, RULES, 0, "hit", random); // the card comes at once
viewOf(table, RULES); // what may leave this device: no shoe, no hidden card
```

- **Plain JSON,** so a table can move to another device in the middle of a hand.
- **The dealer plays by themselves** as soon as the last hand is done. `finish` does it when time is up.
- **`costOf`** says what a choice costs now, or null when it is not possible.
- **A dealer can have rules of their own:** see `Rules`. Measure one before you use it: "goes on until
  18" sounds hard, and gives the player 6.5%.

## Showing it

```ts
const show = createShow(mySeat);
show.rest(view, now); // everything lies there: after a reload
show.next(view, now); // plans the way from what lay there to this view
show.at(now); // every card and chip, with its place, turn and bend
show.heard(before, now); // what is heard in between
show.said(DEALER, now); // what can be read by now: never more than what lies open
```

- **`now` is your own clock,** in seconds. Let it stand still, go slower, or follow a finger.
- **A page may miss a view.** It always goes on from the last one it saw.
- **`tensionOf` decides how long the dealer takes** for a card, from 0.4 to 2.1 seconds. It only looks at
  what lies open, or waiting would tell you which card it is.
- **All times are in `PACE`,** and all places in `places.ts`.

`createTableDrawer(canvas, look, scenery)` draws it.

## All of it together

```ts
const play = createPlay(canvas, { look, scenery, own: mySeat, seats, calm });
play.see({ table, rules, tray, bank }, true); // it lies there already
play.see({ table, rules, tray, bank }); // and from here on it moves
play.watch(() => play.hud); // what can be read on the table now
play.label("0.0", element); // keeps something of the page at its place
```

- **`hasSeen(hud, table)` before you say how a round ended.** A page has the end a moment before the table has
  shown it.
- **`foreseeBet`** is the table as it will be when the host has heard which chips you put down.
- **`values`** are the chips of this table, and `look.chips` has a painting for each of them.
- The table of the site is `games/blackjack/src/look.ts`, and that of a casino in Crime or Die, in big pixels,
  `games/crime-or-die/src/designer/blackjack/look.ts`.

## Good to know

- **A card that is peeled over ends half turned round.** So a hidden card is laid down with a turn of minus
  half a circle.
- **The shader does what `onCard` and `onChip` do** (`motion/shape.ts`). Change both. The tests look at
  the functions: nothing goes through the table, jumps, or stretches.
- **Not every chip of a big bet is drawn.** A stack has at most 14, and knows what it is worth.
- **All 52 faces are painted once,** 288 dots wide: about 33 MB on the graphics card. `dots` in the look
  makes that less.
