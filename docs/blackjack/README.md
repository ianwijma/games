# Blackjack

You and your friends against the dealer. A game of its own first, and later a table in the casinos
of Crime or Die. Both use the same rules, movement, drawing and sound.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part: `packages/cards`. The game: `games/blackjack`.
- What tables in casinos look like, and what ours took from them: [tables.md](tables.md).

## Where it stands

| Step               | State                                                 |
| ------------------ | ----------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/x2eiwofi)    |
| 2. Rules, shared   | Built: `packages/cards/src/blackjack`                 |
| 3. Grey table      | [To play](https://artifact.wijma.cloud/page/ye5ds1nx) |
| 4. Standalone game | Built, and in the next release as a beta              |
| 5. Crime or Die    | Built: see [casino.md](../crime-or-die/casino.md)     |

## An evening

Everybody begins with 200 chips. Win all chips in the tray of a dealer together, and the next one sits
down. When all of you are empty it is over. This is the table as it always is, on normal:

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

## The settings in the lobby

The owner of the room sets the table before the first card (`src/config.ts`). Everybody sees it.

| Setting                  | Choices                              | As always  |
| ------------------------ | ------------------------------------ | ---------- |
| How hard is it           | Easy, normal, hard: the banks        | Normal     |
| Begin against            | One of the five dealers              | Ruth       |
| Everybody begins with    | 50 to 10,000 chips, in eight steps   | 200        |
| How long friends wait    | No clock, 10, 20 or 40 seconds       | 20 seconds |
| Decks of cards           | 1, 2, 4 or 6                         | 4          |
| Split, double, six cards | On or off. A dealer's own rule stays | On         |
| Giving chips to a friend | On or off                            | On         |

Measured like the table above, 1,500 evenings each. On normal, unless it says something else:

| Setting                     | You break the first bank | All of them | Rounds |
| --------------------------- | ------------------------ | ----------- | ------ |
| Easy                        | 74%                      | 6.8%        | 71     |
| **Normal, as always**       | 63%                      | 2.7%        | 75     |
| Hard                        | 43%                      | 0.8%        | 71     |
| 50 chips                    | 28%                      | 0.9%        | 39     |
| 500 chips                   | 83%                      | 5.4%        | 111    |
| 1,000 chips                 | 91%                      | 8.9%        | 145    |
| 5,000 chips                 | 98%                      | 31.5%       | 221    |
| 10,000 chips                | 99%                      | 44.7%       | 253    |
| Begin at Otto, 500 chips    | 33%                      | 4.3%        | 89     |
| Begin at Vera, 2,000 chips  | 43%                      | 13.9%       | 86     |
| Begin at Bruno, 5,000 chips | 35%                      | 34.9%       | 65     |

- **The lobby says how good your chances are** ("about 1 evening in 40"). That is a short sum
  (`chanceOfAll`) and not these numbers, but it stays close to them. It does not look at the house rules.
- **The banks of hard are bigger from the start,** not only twice as big: with twice the chips everywhere
  all five banks went only from 2.7% to 1.7%.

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

With cards out of a real shoe, that gets thinner while you play, the house keeps a bit less. Measured with 26
to 28 million rounds each, give or take 0.04. A player who gets half a chip rounded up has a bit more yet.

| Decks                  | The house keeps |
| ---------------------- | --------------- |
| 6                      | 0.15%           |
| 4, as on the site      | 0.12%           |
| **2, in Crime or Die** | **0.00%**       |

**Tense** is how far apart the chances are that the next card can bring (`tensionOf`), 0.7 or more
on a scale of 0 to 1. In an experiment with a game like blackjack, what people said they felt went
the same way as this number (r = 0.80, [Li, Bramley and Gureckis, 2019](https://escholarship.org/uc/item/84z6w4n8)).
