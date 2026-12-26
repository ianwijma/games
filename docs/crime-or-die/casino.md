# Crime or Die: playing in a casino

Feedback 215 (P46): you can play the games of a casino, some of them with friends at one table. The plan comes from the
[research](research/50-casino-games.md). It is play money only, and nothing here ever touches real money.

## Parts

| #   | Part                                                     | State |
| --- | -------------------------------------------------------- | ----- |
| 1   | Sitting down, the purse of a house, and the slot machine | Built |
| 2   | Blackjack, up to five friends at one table               | Next  |
| 3   | One board for roulette and all tables like it            | Later |
| 4   | A tin race, dice, and fast poker against each other      | Later |
| 5   | Cheating together, and being thrown out for it           | Later |

## The purse of a house

**Every casino has an amount of cash for the day.** What you win comes out of it, and what you lose goes into it. Empty is
empty: then the house is closed until tomorrow. So no trick can ever bring more than that.

|                         | Back room  | Slot hall    | Casino        | Grand casino   |
| ----------------------- | ---------- | ------------ | ------------- | -------------- |
| Part of today's quota   | 10%        | 20%          | 50%           | 100%           |
| On day 1, for one       | $500       | $1,000       | $2,500        | $5,000         |
| Bets of a slot machine  | $1 $5 $10  | $1 $5 $20    | $5 $25 $50    | $10 $50 $100   |
| Chips at a table        | 5 10 25 50 | 10 25 50 100 | 25 50 100 250 | 50 100 250 500 |
| With heat you get in at | Any heat   | 1            | None          | None           |

- **When a day asks twice as much of a player,** all bets are twice as high.
- **Who roams free** has the purse of day 1. An empty one is full again after 15 minutes.
- **What you win is in your bag,** not in the bank. You still have to get out with it.

## Sitting down

- **Beside a free stool** the action button says "Play". On a desktop that is E. Walking away gets you up again, and so does
  E, Escape or the button "Stand up".
- **The city stays on the screen:** above the machine on a phone that stands up, beside it otherwise. The clock goes on. When
  somebody knocks you off your stool, you see it coming.
- **Friends see you sit there,** and nobody else gets that stool.
- **Not with a gun:** while you play you do not shoot.

## The slot machine

| Three of a kind | Pays, times the bet | Chance           |
| --------------- | ------------------- | ---------------- |
| Donut           | 2                   | 12%              |
| Handcuffs       | 3                   | 6%               |
| Siren           | 5                   | 3%               |
| Crowbar         | 10                  | 1.3%             |
| Gold tooth      | 25                  | 0.4%             |
| Getaway car     | 50                  | 0.14%            |
| Safe            | The whole purse     | 5% x bet / purse |

- **It gives back 92 of every 100 dollars,** and says so itself under "What pays". One in four and a half pulls wins.
- **No win is smaller than the bet,** the reels never show "nearly" on purpose, and nothing plays by itself.
- **A pull takes 2.8 seconds.** The bet is gone at once, and the money comes when the last reel stands still.

## Who decides

- **The owner's device** draws every result, and knows what everybody has. A page only says "this stool" and "this bet".
- **Every table has dice of its own,** with a secret number that is thrown when a city begins. The seed of a city can be typed
  by anybody, so nobody can work out what comes next from that.
- **A save** has the purses in it. A win that still turns is counted as yours already.
- **In the code:** the rules are in `src/casino/`, who sits where in `play/casinos.ts`, and the screen in
  `designer/casino.tsx`. A new game is one class with the six functions of `Game` in `casino/table.ts`.

## Not decided by the owner yet

All of this is the advice of the research, built to be tried (rows 363 to 365): that playing honestly loses in the long run,
how much is in a purse, with how much heat you get in, and the order of the games.
