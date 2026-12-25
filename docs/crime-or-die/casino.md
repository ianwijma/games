# Crime or Die: playing in a casino

Feedback 215 (P46): you can play the games of a casino, some of them with friends at one table. The plan comes from the
[research](research/50-casino-games.md). It is play money only, and nothing here ever touches real money.

## Parts

| #   | Part                                                     | State |
| --- | -------------------------------------------------------- | ----- |
| 1   | Sitting down, the purse of a house, and the slot machine | Built |
| 2   | Blackjack, up to five friends at one table               | Built |
| 3   | One board for roulette and all tables like it            | Built |
| 4   | A tin race, dice, and fast poker against each other      | Next  |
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

## Blackjack

- **Everybody plays against the dealer,** not against each other. When the dealer goes over 21, the whole table wins.
- **Nobody waits for one player after the other.** At every step all of them choose at the same moment, and then the cards
  come. With friends there are 10 seconds to bet and 9 to choose, and it goes on as soon as everybody did. Alone there is no
  clock.
- **You can** hit, stand, and double with your first two cards: twice the bet for one more card. No splitting yet.
- **The dealer** draws up to 16 and stands on 17. An ace with a ten pays 3 to 2. A draw is your money back.
- **Whoever plays well** loses about 1% of what they bet in the long run.
- **At most a tenth of the purse** on one hand, in chips. "Again" is the same bet as the last time.
- **Four decks in a shoe,** shuffled again when a quarter is left. Whoever remembers what is gone knows something. That is
  allowed, and hard.
- **When the house has less than all of you win,** everybody first gets their own bet back, and then you share the rest.
- **Whoever gets up in the middle of a hand** gets half of the bet back. Somebody new is in from the next round.
- **The hidden card** never goes to anybody's page before the dealer turns it. So nobody can find it in there.

## Roulette, the money wheel, three dice and baccarat

One screen for four games, because they go the same way: everybody bets at the same moment, one result comes, and it counts
for all of them. The rules of a round are in `casino/board.ts`, and what there is to bet on in `casino/boards.ts`.

| Game        | What you bet on                                                     | Pays          | The house keeps     |
| ----------- | ------------------------------------------------------------------- | ------------- | ------------------- |
| Roulette    | Red, black, odd, even, a half, a dozen, or one of 37 numbers        | 1, 2 or 35    | 2.7%                |
| Money wheel | One of five signs on a wheel with 50 stops                          | 1 to 23       | 4%                  |
| Three dice  | Small, big, one number, or a triple                                 | 1 to 30       | 2.8%, 7.9% or 13.9% |
| Baccarat    | Player, Banker or a tie. The cards are drawn by their own old rules | 0.95, 1, or 8 | 1.1%, 1.2% or 14.4% |

- **Choose a chip, tap a field.** Another tap puts one more down, and "Undo" takes the last one back. "Again" is the same as
  the last time.
- **The numbers of roulette** are one tap further, behind "Numbers", so whoever does not want them is not bothered.
- **You see the chips of friends** on the fields: a token in their colour, with their first letter.
- **With friends there are 12 seconds to bet.** It begins sooner when everybody is ready. Alone there is no clock.
- **At most a tenth of the purse** on something simple, a tenth of that on a number, and ten fields at once.
- **"No more bets" comes first,** and only then the result is drawn. So nobody can bet on something that is known already.
- **The wheel and the ball** really stop on what came out. For who does not want movement they only stand there.
- **At a money wheel and at the dice** you stand, because there are no stools.

## Who decides

- **The owner's device** draws every result, and knows what everybody has. A page only says "this stool" and "this bet".
- **Every table has dice of its own,** with a secret number that is thrown when a city begins. The seed of a city can be typed
  by anybody, so nobody can work out what comes next from that.
- **A save** has the purses in it. A win that still turns is counted as yours already.
- **In the code:** the rules are in `src/casino/`, who sits where in `play/casinos.ts`, and the screen in
  `designer/casino.tsx`. A new game is one class with the functions of `Game` in `casino/table.ts`, and one panel.

## Not decided by the owner yet

All of this is the advice of the research, built to be tried (rows 363 to 367): that playing honestly loses in the long run,
how much is in a purse, with how much heat you get in, and the order of the games.
