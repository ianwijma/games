# Cards

A table with playing cards and chips: the rules of blackjack and fast poker, how everything moves, how
it looks in 3D and how it sounds. Both games use it, and so do their tables in the casinos of Crime or Die.
Baccarat is the third game on it, with a card that you bend open.

It knows **no wallet and no clock**, and it decides nothing about looks: a game passes those in. The
table of the site is in `draw/site.ts`, for who wants that one.

| Part                | What                                                                          | Pure |
| ------------------- | ----------------------------------------------------------------------------- | ---- |
| `cards.ts`          | Cards as numbers from 0 to 51, and the shoe they come out of                  | Yes  |
| `blackjack/`        | The rules (`table`), chances (`odds`), places, and who moves when             | Yes  |
| `blackjack/play.ts` | All of it together on one page                                                | No   |
| `poker/`            | The same for fast poker, with what a hand is worth and computer players       | Yes  |
| `poker/play.ts`     | All of it together on one page, and `often.ts`: how often you win, meanwhile  | No   |
| `baccarat/`         | Counting, chances, prices, the bend, and what lies on the table when          | Yes  |
| `baccarat/held.ts`  | One big card in a hand: a finger bends it, and at the end it falls open       | No   |
| `motion/`           | How a card and a chip move: every move is a function of time                  | Yes  |
| `draw/`             | Cards that bend, chips and brass cups, on `@games/stage`. Plain faces, a site | No   |
| `sound.ts`          | Nine sounds as samples, and little tunes. No sound files                      | Yes  |

Fast poker and baccarat have names of their own for the same things, so they are doors of their own:
`@games/cards/poker` and `@games/cards/baccarat`.

## The rules of poker

```ts
const table = openPoker();
sitDown(table, 0);
dealPoker(table, [0, 1, 2], 5, random, purseOf); // a step of 5 from everybody: says who pays what
pick(table, 0, "double", purseOf(0)); // under their cup. The last one makes all cups go up
finishPoker(table); // time is up: who said nothing is out
pokerView(table, 0); // what seat 0 may know: no deck, no cards of others, no choices
guestPicks(pokerView(table, 1), 1, habits, random); // the computer sees what its chair sees
const odds = openOdds([mine, null, null], board, random); // how often everybody wins, null: any two cards
while (!odds.more(50)); // in small pieces, or a phone stutters
odds.often(); // [48, 26, 26]
```

**Nothing may tell what is still a secret:** not a view, a movement, a sound or how long something
takes. `show.test.ts` compares two worlds that differ in one secret. Read
[docs/fast-poker/README.md](../../docs/fast-poker/README.md) before you change something here.

## The rules of blackjack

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

## Blackjack, all of it together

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
- **The game chooses its table:** `layout` says where everything lies, and `scenery` what stands there. Both have to
  be of the same table.

| Table                      | `layout`            | `scenery`                                             |
| -------------------------- | ------------------- | ----------------------------------------------------- |
| Narrow, for a small screen | None: the default   | `games/crime-or-die/src/designer/blackjack/look.ts`   |
| Official, half a circle    | `roundPlaces(tall)` | `games/blackjack/src/official.ts`, on `draw/round.ts` |

`tall`: a screen that stands up sees the middle of that same table from close by. What real tables look like is in
[docs/blackjack/tables.md](../../docs/blackjack/tables.md).

## Fast poker, all of it together

```ts
const play = createPokerPlay(canvas, {
  look,
  scenery,
  own: mySeat,
  seats,
  calm,
  lift: true,
  alone,
});
play.see(view, computers, true); // it lies there already. `computers`: the seats that take a moment to think
play.see(view, computers); // and from here on it moves
play.watch(() => play.hud); // what can be read on the table now, and when somebody may choose
const question = oddsQuestion(view, mySeat, play.hud); // how often do I win? Null: nothing to say
const stop = countOdds(question, mySeat, random, (often) => show(often[mySeat]));
```

- **Only believe `hud`.** The view has the choices of all of them a moment before the cups go up.
- **`low: true`** is another table, for a picture that is wider than it is high: all others in one row, and
  your cup beside your cards.
- **`values`** are what the chips of this table are worth, and `lift: false` turns your cards over by themselves.
- The table of the site is `games/fast-poker/src/look.ts`, and that of a casino in Crime or Die
  `games/crime-or-die/src/designer/poker/look.ts`.

## Baccarat: a card that bends open

```ts
const held = createHeld(canvas, { back, calm, onEdge, onWants }); // over the table, on nothing
held.take({ id, may: ANY, suit: 0, card: null, yours: true, opens: true }, from);
held.press(x, y); // a finger. `tap()` does the same without one
// onEdge(LONGSIDE): somebody looks at that edge. Ask the host, and say what it told:
held.know({ may: afterEdges(kindOf(card), LONGSIDE), suit });
// onWants(): it is bent so far that it wants to fall open
held.know({ may: [kindOf(card)], card }); // and it does

const show = createTableShow();
show.next(scene, now); // what lies where now, and every card and chip goes there

// All of it together on one page, for any game with such a card
const play = createBendPlay(canvases, { view, look, scenery, back, hand, lay, keyOf, asks, calm });
play.see(view); // the newest one. Cards and chips go there in their own time
play.watch(() => play.hud); // only this may be read around the table
play.press(x, y); // and `move`, `release`, `tap`
```

- **A game gives `lay`:** out of a view, what lies where and which card is in a hand. The site and the casinos of Crime or Die
  have their own (`games/baccarat/src/lay.ts`, `games/crime-or-die/src/designer/baccarat/lay.ts`).
- **A game hears `asks`:** somebody looks at an edge, wants to open, or has seen all their own cards.

- **A page is told what a card can be, never which one it is,** until it opens. `farthest` stops the bend before
  anything shows that is not known yet.
- **The game says what there is to see** (`Scene`), and `createTableShow` moves it. It knows no rules, so all three ways
  to play use it.
- **Cards on each other need `HIGHER`,** or the picture flickers between the two.

What an edge tells, and all the numbers: [docs/baccarat/README.md](../../docs/baccarat/README.md).

## Good to know

- **A card that is peeled over ends half turned round.** So a hidden card is laid down with a turn of minus
  half a circle. And it comes to you while it goes over: one that is only lifted has to go back as far.
- **`motion/things.ts`** keeps which thing goes where when. Both games plan their moves on it.
- **The shader does what `onCard` and `onChip` do** (`motion/shape.ts`). Change both. The tests look at
  the functions: nothing goes through the table, jumps, or stretches.
- **Not every chip of a big bet is drawn.** A stack has at most 14, and knows what it is worth.
- **All 52 faces are painted once,** 288 dots wide: about 33 MB on the graphics card. `dots` in the look
  makes that less.
