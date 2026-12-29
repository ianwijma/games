# Blackjack

You and your friends against the dealer. A game of its own first, and later a table in the casinos
of Crime or Die. Both use the same rules, movement, drawing and sound.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part: `packages/cards`. The game: `games/blackjack`.

## Where it stands

| Step               | State                                                    |
| ------------------ | -------------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/x2eiwofi)       |
| 2. Rules, shared   | Built: `packages/cards/src/blackjack`                    |
| 3. Grey table      | [To play](https://artifact.wijma.cloud/page/ye5ds1nx)    |
| 4. Standalone game | Being built. A pull request with a preview comes with it |
| 5. Crime or Die    | When the owner is happy with the standalone game         |

## An evening

Everybody begins with 200 chips. Win all chips in the tray of a dealer together, and the next one sits
down. When all of you are empty it is over.

| Dealer | Chips, for each of you | Most on a hand | Their rule                                 | The house keeps | You break the bank |
| ------ | ---------------------- | -------------- | ------------------------------------------ | --------------- | ------------------ |
| Ruth   | 100                    | 50             | None                                       | 0.2%            | 63%                |
| Stella | 400                    | 100            | I go on until I have 18                    | -6.5%           | 57%                |
| Otto   | 1,000                  | 250            | Five cards win                             | -1.3%           | 45%                |
| Vera   | 2,500                  | 750            | Both my cards lie open, but a draw is mine | -2.5%           | 45%                |
| Bruno  | 4,000                  | 1,500          | A draw is mine                             | 9.2%            | 38%                |

- **All five in one evening:** about 1 in 40. Measured with 1,500 evenings of one good player who bets
  a quarter of what they have. Half of those evenings were over within 75 rounds.
- **A rule that sounds hard can be a present.** Stella was the last dealer first, until the numbers said
  that nobody is easier: going on until 18 means going over 21 a lot. So measure a rule before you add it.
- **Whoever wins more than is in the tray gets all of it,** and the bank is broken.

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
- **The clock only runs when somebody waits** for somebody else. After two times that it ran out for
  the same person, nobody waits for them any more until they do something.

## Numbers

Worked out with the real rules, 40,000 rounds each, by players who always do the best thing.

| Rules                               | The house keeps            |
| ----------------------------------- | -------------------------- |
| Hit and stand                       | 2.42%                      |
| And double (Crime or Die today)     | 1.09%                      |
| And split                           | 0.37%                      |
| And six cards win                   | 0.20%                      |
| And five cards win, in place of six | -1.25%: you beat the house |

| At the table | All of you win | All of you lose | Rounds with a really tense card |
| ------------ | -------------- | --------------- | ------------------------------- |
| 1            | 44%            | 47%             | 38%                             |
| 2            | 29%            | 31%             | 53%                             |
| 4            | 20%            | 16%             | 66%                             |
| 5            | 18%            | 13%             | 69%                             |

**Tense** is how far apart the chances are that the next card can bring (`tensionOf`), 0.7 or more
on a scale of 0 to 1. In an experiment with a game like blackjack, what people said they felt went
the same way as this number (r = 0.80, [Li, Bramley and Gureckis, 2019](https://escholarship.org/uc/item/84z6w4n8)).
