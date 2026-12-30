# Slot machine

Solo, on your own phone. No room, no relay, no money. A machine with a heavy lever and five drums, and
a card with nine tasks. A game of its own first, and later the slot machines of Crime or Die.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part (drums, lever, coins, drawing, sound): `packages/wheels/README.md`.
- The game: `games/slot-machine`.

## Where it stands

| Step               | State                                                   |
| ------------------ | ------------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/pyfdfumz)      |
| 2. Grey machine    | [Played](https://artifact.wijma.cloud/page/8cll0e6n)    |
| 3. Standalone game | Merged, a beta from release 0.6.0 on                    |
| 4. Crime or Die    | Built, with a preview. The owner plays it and says more |

## The game

| Part      | What it does                                                                                                         |
| --------- | -------------------------------------------------------------------------------------------------------------------- |
| Lever     | Pull it down with your finger, anywhere on the machine, or press the button. The space bar does the same             |
| Turn      | Three pulls. In between you hold the drums that you like, and the others turn again. Then you tick one task          |
| Card      | Nine tasks and nine turns: three easy ones, three in between and three hard ones. One card in three has gold         |
| Nudge     | Moves one drum by one place. Three on a card                                                                         |
| Coins     | Only your score. 5, 10, 20 or 50 for a task, 25 for three squares in a row, and 100 for a full card                  |
| Jackpot   | Five stars on the line take all that is in it. It begins with 250 coins, and every pull puts 5 in                    |
| Joker     | Is any sign you need, once. The first three times that one helps, the machine points at it and says which sign it is |
| Ready     | A square that you can tick lights up, and shows the line itself in place of an example: also where a joker lies      |
| Your book | All 24 tasks, and how often you did each. As long as you miss one that is not gold, one of those is on your card     |
| Hints     | In your first three turns the machine points at what a good player would do, with the chance. Again from the menu    |
| Your game | Stays in the browser: the card you are on, your book and your best card                                              |

## Why this game

A slot machine is thin because you decide nothing: you pull, and then you only wait. The grey machine
had three answers: Card (hold drums for tasks), Stop (stop every drum yourself) and Build (paste signs
on your own drums). The owner played all three and chose Card.

## Numbers

Bots with the code of the game, from before there was a jackpot. With it, who does what the hints say gets
some 330 coins for a card: now and then a square is given up for the jackpot.

| Card                       | Coins | Squares | Full card |
| -------------------------- | ----- | ------- | --------- |
| Pulls once                 | 56    | 4.2     | 0%        |
| Always holds what is alike | 134   | 6.4     | 0.8%      |
| Does what the hints say    | 339   | 8.6     | 59%       |

**The level of a task is its chance,** for somebody who goes for it and holds the right drums, in one turn
without a nudge. A test keeps every task of every machine to it (`problemsOf` in `packages/wheels`).

| Easy, 70% or more | Middle, 45% or more   | Hard, 23% or more      | Gold                  |
| ----------------- | --------------------- | ---------------------- | --------------------- |
| Two pairs 94      | 4 cherries 65         | 3 bells 43             | Bells at both ends 22 |
| A star 87         | 3 plums 64            | One of each 39         | 2 jokers 21           |
| 3 lemons 80       | Plum in the middle 58 | No cherry, no lemon 38 | 3 stars 21            |
| 2 bells 76        | Mirror 53             | 4 plums 30             | Zigzag 20             |
| Three and two 75  | 2 stars 53            | 5 the same 29          | 4 bells 15            |
| 4 the same 74     | 4 lemons 48           | 5 cherries 25          | 5 plums 7             |

- **Measure a rule before you keep it.** With a nudge in every turn, a perfect player filled 85% of the cards.
- **The advice looks at every way the drums can stop,** so it is true. It takes 5 ms.

## The jackpot

The owner chose five stars, and a big pot. Measured with a bot that does what the hints say: 2,600 cards for
five stars, some 1,400 for the others. 0.39% is the chance for a turn in which you only go for the jackpot.

| What it takes | In a turn that goes for it | It comes once in |
| ------------- | -------------------------- | ---------------- |
| **5 stars**   | 0.39%                      | **11 cards**     |
| 5 bells       | 2.1%                       | 2 cards          |
| 3 jokers      | 4.1%                       | 1 card           |
| 4 stars       | 4.4%                       | 1 card           |

- **It is a choice too:** the hints go for it about four times in three cards, when the pot is worth more
  than the square you give up for it. With 250 in it that is nearly never.
- **On average it pays 1,600 coins,** and a card some 330. With 2 coins for every pull it was 870 coins, once
  in 13 cards: what goes in makes it bigger, and hardly more often.
- **It does not count for your best card.** It is luck, and one jackpot would be your best card forever.
- **It is yours at the moment that the drums stand still,** also when you close the page in the middle.
- Once in a turn. The turn goes on after it, and the same line may be good for a square.

## Another machine

A machine is data: its signs, drums, tasks, prizes and jackpot, and what it looks like. There are four of them,
in `packages/wheels/src/slots/machines`: Fruit, Street, Heist and High society. The site has the one with fruit,
and every kind of house in Crime or Die has another one, see
[the slot machine there](../crime-or-die/casino.md#the-slot-machine). A preview of a pull request also has a page
for Street: `/slot-machine/street/`, or "Another kind of machine" in the menu.

A preview also has a button for the jackpot at the next pull. A release has none of this:
`scripts/check-test-tools.mjs` proves it.

## Fair play

- Every place on a drum comes up as often as any other. What you see on it is what the chances are, and the
  menu says how many of each sign there are.
- Nothing slows down or gets louder when you nearly have something.
- There is no bet, so no loss can look like a win. You never need coins, so nobody can be broke.
- Nothing plays by itself. A card ends after nine turns, and the next one only comes when you ask for it.
- No daily presents, and nothing to lose when you stay away.
