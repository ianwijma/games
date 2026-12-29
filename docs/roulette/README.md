# Roulette

One wheel, and all your friends around it. A game of its own first, and later the roulette tables in the
casinos of Crime or Die. Both use the same wheel, ball, drawing and sound.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part: `packages/wheels`. The game: `games/roulette`.

## Where it stands

| Step               | State                                                                              |
| ------------------ | ---------------------------------------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/5f63wo73)                                 |
| 2. The ball        | Built: `packages/wheels/src/roulette`                                              |
| 3. Grey wheel      | [Played](https://artifact.wijma.cloud/page/wgiucboh). The owner loves the ball     |
| 4. Standalone game | Built, with a preview. The owner plays it and says more                            |
| 5. Crime or Die    | When the owner is happy with the standalone game                                   |

## An evening

- **Everybody bets at the same moment,** at a real table that fills the phone. 10 new chips for every
  spin: play them, because you cannot keep them.
- **When all are ready the wheel spins.** The camera goes up to the wheel, and closer to the ball when it
  slows down. Back at the table the chips go where they belong.
- **Then the four with the fewest points put their name on a number.** The ball in there brings them 20
  points, whatever they bet on. At the tenth spin every pocket has a name.
- **Who has the most after ten spins wins.** The last one counts three times.

## Nobody can know the number too early

- **It is drawn when nobody can bet any more** (`spins` in `games/roulette/src/game.ts`).
- **From then on a view has it,** because every page needs it to show the same ball. Somebody who reads
  the messages of the relay knows it some seconds early, and can do nothing with it.
- **The page keeps it to itself** until the ball lies still (`play.ts`): no number, no light, no points and
  no sound before that. A bug report does not have it either.
- **How long a spin takes says nothing:** the round goes on at a time that only depends on the throw.

## The ball

It is a real one, not a planned movement. How that ends on a drawn number is in
[the README of the package](../../packages/wheels/README.md).

|                                 | A formula             | Our own engine | Rapier         |
| ------------------------------- | --------------------- | -------------- | -------------- |
| One fall                        | 0 ms                  | 0.35 ms        | 32 ms          |
| One spin, with about 27 tries   | 0 ms                  | about 16 ms    | about 900 ms   |
| Size, zipped                    | about 1 KB            | 3 KB           | 655 KB         |
| When it hits what, and how hard | Made up               | Real           | Real           |

A formula would be enough. The real ball costs nothing extra, and gives every tick at the right moment.
Box3D was not tried with this wheel.

| Against real balls                | Real                                  | Ours              |
| --------------------------------- | ------------------------------------- | ----------------- |
| From the first touch to the end   | 9 pockets, from 25 spins in a lab     | 8, from -3 to 49  |
| Jumping over the numbers          | 1.5 to 2 s, from one recording        | 1.6 s             |
| Loud ticks                        | 14, the same recording                | 12                |
| On the rim                        | About 20 s                            | 7 to 9 s, chosen  |

## Tension

In how many of the 37 numbers can the ball still end, for somebody who watches well? Worked out from 160
spins, each going on 120 times from every moment, with 3% wrong in its speed.

| Seconds before the end | Real ball | Crime or Die today | Chance of a red that wins | Of six beside each other | Of one number |
| ---------------------- | --------- | ------------------ | ------------------------- | ------------------------ | ------------- |
| 3                      | 28        | 2.6                | 46%                       | 21%                      | 4%            |
| 2                      | 22        | 1                  | 46%                       | 29%                      | 5%            |
| 1.5                    | 14        | 1                  | 48%                       | 48%                      | 13%           |
| 1                      | 5         | 1                  | 66%                       | 88%                      | 52%           |
| 0.6                    | 1.6       | 1                  | 89%                       | 99%                      | 87%           |

Today is for somebody who knows that the ball always stops at the top.

## A fair zero

What the house keeps, worked out exactly and played 3 million times.

| When it is zero             | Every bet | Red and so on |
| --------------------------- | --------- | ------------- |
| All bets are lost (today)   | 2.70%     | 2.70%         |
| Half back on red and so on  | 2.70%     | 1.35%         |
| **All bets come back**      | 0.00%     | 0.00%         |
| All stays, throw again      | 0.00%     | 0.00%         |
| No zero on the wheel        | 0.00%     | 0.00%         |

A bet on `n` numbers gives back 36 / n times itself. With 36 numbers and a zero that returns it, that is
exactly 1 for every `n`. A bet on the zero itself then has to pay 36 to 1, not 35.

## An evening

Ten spins with four players, 30,000 to 40,000 evenings each. The players are simple: careful, in between
or bold, and who is behind dares more. So these compare ways, and do not say what real friends do.

| Chips                                 | The second has more than half of the first |
| ------------------------------------- | ------------------------------------------ |
| Your own, bet all you like            | 33%                                        |
| Your own, with a limit that rises     | 37%                                        |
| 10 new ones every spin                | 73%                                        |
| 10 new ones, and pockets with a name  | 80%                                        |

Four pockets get a name after every spin, so the wheel is full at the tenth. The ball then falls in a
pocket with a name 4.9 times in an evening, and 2.6 of those are in the last three spins.
