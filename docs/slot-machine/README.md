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
| 3. Standalone game | Built, with a preview. The owner plays it and says more |
| 4. Crime or Die    | When the owner is happy with the standalone game        |

## The game

| Part      | What it does                                                                                                      |
| --------- | ----------------------------------------------------------------------------------------------------------------- |
| Lever     | Pull it down with your finger, anywhere on the machine, or press the button. The space bar does the same          |
| Turn      | Three pulls. In between you hold the drums that you like, and the others turn again. Then you tick one task       |
| Card      | Nine tasks and nine turns: three easy ones, three in between and three hard ones. One card in three has gold      |
| Nudge     | Moves one drum by one place. Three on a card                                                                      |
| Coins     | Only your score. 5, 10, 20 or 50 for a task, 25 for three squares in a row, and 100 for a full card               |
| Joker     | Is whatever you need, once                                                                                        |
| Your book | All 24 tasks, and how often you did each. As long as you miss one that is not gold, one of those is on your card  |
| Hints     | In your first three turns the machine points at what a good player would do, with the chance. Again from the menu |
| Your game | Stays in the browser: the card you are on, your book and your best card                                           |

## Why this game

A slot machine is thin because you decide nothing: you pull, and then you only wait. The grey machine
had three answers: Card (hold drums for tasks), Stop (stop every drum yourself) and Build (paste signs
on your own drums). The owner played all three and chose Card.

## Numbers

Bots with the code of the game.

| Card                       | Coins | Squares | Full card |
| -------------------------- | ----- | ------- | --------- |
| Pulls once                 | 56    | 4.2     | 0%        |
| Always holds what is alike | 134   | 6.4     | 0.8%      |
| Does what the hints say    | 339   | 8.6     | 59%       |

**The level of a task is its chance,** for somebody who goes for it and holds the right drums, in one turn
without a nudge. A test keeps every task to it (`LEVELS` in `tasks.ts`, `chanceOf` in `advice.ts`).

| Easy, 70% or more | Middle, 45% or more   | Hard, 23% or more      | Gold                  |
| ----------------- | --------------------- | ---------------------- | --------------------- |
| Two pairs 94      | 4 cherries 65         | 3 bells 43             | Bells at both ends 22 |
| A star 87         | 3 plums 64            | One of each 39         | 2 jokers 21           |
| 3 lemons 80       | Plum in the middle 58 | No cherry, no lemon 38 | 3 stars 21            |
| 2 bells 76        | Mirror 53             | 4 plums 30             | Zigzag 20             |
| Three and two 75  | 2 stars 53            | 5 the same 29          | 4 bells 15            |
| 4 the same 74     | 4 lemons 48           | 5 cherries 25          | 5 plums 7             |

- **Measure a rule before you keep it.** With a nudge in every turn, a perfect player filled 85% of the cards.
- **The advice looks at every way the drums can stop,** so it is true. It takes 2 ms.

## Fair play

- Every place on a drum comes up as often as any other. What you see on it is what the chances are, and the
  menu says how many of each sign there are.
- Nothing slows down or gets louder when you nearly have something.
- There is no bet, so no loss can look like a win. You never need coins, so nobody can be broke.
- Nothing plays by itself. A card ends after nine turns, and the next one only comes when you ask for it.
- No daily presents, and nothing to lose when you stay away.
