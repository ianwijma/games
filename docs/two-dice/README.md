# Two dice

Craps in plain words: one of you throws, and the whole table wins or loses with it. A game of its own,
and the dice tables in the [casinos of Crime or Die](../crime-or-die/casino.md#two-dice). Both use the same
dice, bets, engine and sound.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md). Which engine, and how it was measured: [engine.md](engine.md).
- The shared part: `packages/tumble`. The game: `games/two-dice`.

## Where it stands

| Step               | State                                                                                |
| ------------------ | ------------------------------------------------------------------------------------ |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/11rc1x5w)                                   |
| 2. Grey table      | [Played](https://artifact.wijma.cloud/page/v4rluz2e). The owner chose all three ways |
| 3. Standalone game | Played, and the owner enjoys it                                                      |
| 4. Crime or Die    | [Built](../crime-or-die/casino.md#two-dice), waits for the owner's playtest          |

## Three ways to play

The owner of the room chooses one, and when the evening is over.

|                  | Number                                                | Jump off                             | Fill up                                    |
| ---------------- | ----------------------------------------------------- | ------------------------------------ | ------------------------------------------ |
| The question     | What comes first: the number, or a 7?                 | How long do you dare to stay on?     | Once more, or lock what is lit?            |
| You play         | Against each other, on the same dice                  | Against each other, on the same dice | Together, against the 7                    |
| What you do      | Put chips on the cloth, $100 for every number         | Stay on, or leave with what you have | Throw, or shout what the thrower should do |
| A 7              | Takes all but the bets on the 7                       | Takes all from who is still on       | Puts out what is not locked                |
| The dice go on   | After a 7                                             | After a 7, or when everybody is off  | After a 7, or a lock                       |
| The evening ends | After 5, 10, 15 or 20 sevens                          | After 5, 10, 15 or 20 turns          | After 1, 3 or 5 boards                     |
| Or               | When everybody had the dice 1, 2 or 3 times, or never | The same                             | The same                                   |

"Never" means: when all friends press "This was the evening".

## The lessons

One for every way to play, of about a minute (`school.ts`, `Lesson.tsx`). They are in the lobby ("New here?
Learn it in a minute") and in the menu. Who is alone and new is asked once, before the first throw.

- **You do it yourself,** at the real table with the real rules (`Table.tsx` is the same one). An arrow points
  at what the words are about, and time stands still as long as you read.
- **Whatever else you tap says why it is not that one,** and also when it is just as good.
- **Only the dice and what the computer players do are chosen,** so that the story happens. The last words of
  every lesson say so.
- **Every number in the words is worked out,** and `school.test.ts` checks what they claim.
- **The arrow and the bubble are shared:** `Pointer` in `@games/react`.

When to lock in Fill up, from every board that there can be: mostly throw once more. Lock when only one box
is dark and two or more turns come after this one. Never lock in the last turn.

## Every bet is fair

A dollar on any field brings back a dollar on average. `odds.test.ts` works that out exactly, and
`game.test.ts` plays thousands of rounds.

| Field            | It wins when                     | How often       | For $10                       |
| ---------------- | -------------------------------- | --------------- | ----------------------------- |
| The number first | It comes before a 7              | 33%, 40% or 45% | $20, $15 or $12               |
| The 7 first      | The other way around             | 67%, 60% or 55% | $5, $6.67 or $8.33            |
| This throw       | 3, 4, 9, 10, 11, and 2 and 12    | 44%             | $10, and $30 on 2 and 12      |
| A box            | Every time that its number comes | 33%, 40% or 45% | $20, $15 or $12, and it stays |

The first number is for a 4 or 10, the second for a 5 or 9, the third for a 6 or 8. A chip on the 7 is
$20, $15 or $12, so that it always wins a round $10. How often a box wins is for at least once before the 7.

- **Jump off:** 2 and 12 bring 75%, 3 and 11 50%, 4 and 10 20%, 5 and 9 10%, 6 and 8 5%. Together that is
  exactly what the 7 takes, so staying on is never wise and never stupid.
- **Fill up:** six boxes in five turns. How many of 100 boards a table wins:

| Turns with the dice | The best play | Always lock after two | Never lock | Throws, with the best play |
| ------------------- | ------------- | --------------------- | ---------- | -------------------------- |
| 4                   | 29            | 17                    | 23         | 18                         |
| **5**               | **40**        | 29                    | 27         | 21                         |
| 6                   | 51            | 41                    | 32         | 22                         |
| 8                   | 70            | 61                    | 40         | 24                         |

## A real throw with a drawn number

- **The numbers are drawn on the host,** when somebody has let go (`rolls` in `game.ts`). No swipe can
  change them.
- **The throw is worked out in one go,** with our own engine. Then the dice get their numbers on the sides
  where the drawn ones end on top. That happens in the first tenth of a second, in the air.
- **With friends the dice fly at once.** Until the host has said the numbers they go a bit slower, and they
  never come to rest without them.
- **It is the same on every page to the last bit:** only the hand, the direction, the speed and a seed are
  sent.
- **A die that leans, or lies on the other one, does not count.** The next seed is taken, the same on every
  page.
- **The page keeps the numbers to itself** until the dice lie still (`play.ts`): no number, no light, no
  money and no sound before that. A bug report does not have them either.

## With many

- **1 to 20 friends.** Computer players sit down until there are four, and the owner can change that. Each
  of the 19 has a habit: always the 7, only this throw, stays until it hurts.
- **Nobody waits for ever.** The clock runs only when somebody waits for somebody else. The table throws for
  who does not, and after two times it does not wait for them any more.
- **Everybody chooses at the same moment.** Bets and jumps of the others are shown when all are done.
- **A shout is one tap,** once for every throw, with knuckles on the wood of the table.
