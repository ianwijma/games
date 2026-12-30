# Three dice

Three dice under a dome (casinos call it sic bo), in plain words. A game of its own first, and later the
three-dice tables in the casinos of Crime or Die.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).

## Where it stands

| Step               | State                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/em2nqpx8)                                    |
| 2. Grey table      | [Ready to play](https://artifact.wijma.cloud/page/ko59y52y), waits for the owner      |
| 3. Standalone game | After that                                                                            |
| 4. Crime or Die    | After the owner is happy with the standalone game                                     |

## What makes it different from Two Dice

At Two Dice you choose, and then the dice roll. Here they already lie there, and nobody knows what they show.
So the dome goes up die by die, and you can choose three times while the answer is under it.

## Three ways to play in the grey table

|              | Open up                                             | Liar                                              | Streak                                    |
| ------------ | --------------------------------------------------- | ------------------------------------------------- | ----------------------------------------- |
| The question | Leave your money, or move it?                       | Is that true?                                     | Higher or lower than the last one?        |
| You play     | On one cloth with friends                           | Against each other                                | Alone                                     |
| What you do  | Move all you have, for what it is worth at that time | Say at least how much lies there, or doubt it    | Say it at once, or after one or two dice  |
| It ends      | After three dice, and then a new $100               | When one is left with hearts                      | At the first wrong one                    |

## Every bet is fair

What a dollar gives back, with the dollar itself. On average it is exactly a dollar, before the first die and
after every one: money that moves is worth the same on every field.

| Field                 | It wins when             | Gives back                                            |
| --------------------- | ------------------------ | ----------------------------------------------------- |
| Small, Big            | 3 to 10, 11 to 18        | 2. Three the same is not special                      |
| A total, 3 to 18      | That is what they are    | 216 through how many ways there are: 8 for 10 and 11, 216 for 3 and 18 |
| A number              | At least one die has it  | 2, 4 or 6 for one, two or three of them               |
| 3 same                | All three are the same   | 36                                                    |

## Liar and Streak, worked out

- **Liar, with the best play of four:** 3 to 3.5 people say something before somebody opens it, 28% is a lie,
  and who opens it is right in 6 of 10. Of the rounds, who always opens it loses 51%, who always lies 32%, who
  never opens it 29%, and who is honest and doubts what is unlikely 25%. 25% is even.
- **Streak:** 3, 2 and 1 points. With the best play a guess comes at once in 32%, after one die in 37% and
  after two in 31%, and a run has some 8 right ones.

## The dome

- **The engine is that of `packages/tumble`, without a change.** Its walls stand still, so everything is worked
  out as seen from inside the dome: when that goes to the left, the dice are pushed to the right.
- **A die may not go faster than 3.3 m/s in there.** Between two looks of the engine a faster one goes further
  than it is wide, and ends up in another one. Two that are in each other stay stuck, so they are pulled apart.
- **A die that leans or lies on another one does not count:** the dome hops, as a real shaker does.
- **The dish turns after every shake,** so that the dice come to light one by one from the front.
- **A die has no eyes until the light falls on it.** Before that the page draws a dark shape, and does not need
  to know the number. No sound, price or pause depends on it either.
