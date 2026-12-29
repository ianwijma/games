# Blackjack

You and your friends against the dealer. A game of its own first, and later a table in the casinos
of Crime or Die. Both use the same rules, movement, drawing and sound.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part: `packages/cards`.

## Where it stands

| Step               | State                                                   |
| ------------------ | ------------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/x2eiwofi)      |
| 2. Rules, shared   | Built: `packages/cards/src/blackjack`                   |
| 3. Grey table      | [To play](https://artifact.wijma.cloud/page/ye5ds1nx), waits for what the owner thinks of it |
| 4. Standalone game | Next, in a pull request with a preview                  |
| 5. Crime or Die    | When the owner is happy with the standalone game        |

## The rules, and why they look like this

- **Plain JSON and pure functions,** with luck from outside (`Dice`). So a table can move to another
  host in the middle of a hand, as `defineGame` asks.
- **No clock and no wallet in there.** The game says when time is up (`finish`, `clear`), and takes
  and gives the money that the functions name. The site uses deadlines, and Crime or Die counts
  seconds of its own.
- **`viewOf` leaves out the shoe and the hidden card.** `secretOf` gives that card to whoever looks
  over the shoulder of the dealer in Crime or Die.
- **The shoe is real:** four decks, shuffled when a quarter is left. So counting cards works.
- **The dealer plays in one go** when all are done, and the page shows it card by card. Nobody can
  choose any more, so knowing it early is worth nothing, and no card has to wait for the network.

## Numbers

Worked out with the real rules, 40,000 rounds each, by players who always do the best thing.

| Rules                                | The house keeps          |
| ------------------------------------ | ------------------------ |
| Hit and stand                        | 2.42%                    |
| And double (Crime or Die today)      | 1.09%                    |
| And split                            | 0.37%                    |
| And six cards win                    | 0.20%                    |
| And five cards win, in place of six  | -1.25%: you beat the house |

| At the table | All of you win | All of you lose | Rounds with a really tense card |
| ------------ | -------------- | --------------- | ------------------------------- |
| 1            | 44%            | 47%             | 38%                             |
| 2            | 29%            | 31%             | 53%                             |
| 4            | 20%            | 16%             | 66%                             |
| 5            | 18%            | 13%             | 69%                             |

**Tense** is how far apart the chances are that the next card can bring (`tensionOf`), 0.7 or more
on a scale of 0 to 1. In an experiment with a game like blackjack, what people said they felt went
the same way as this number (r = 0.80, [Li, Bramley and Gureckis, 2019](https://escholarship.org/uc/item/84z6w4n8)).
