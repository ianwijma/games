# Three dice

Three dice under a dome (casinos call it sic bo), in plain words. A game of its own first, and then the
three-dice tables in the casinos of Crime or Die. Both use the same dome, engine and sound.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part: `packages/tumble/src/dome` and `sicbo.ts`. The game: `games/three-dice`. The tables in a
  casino: `casino/dome*.ts` and `designer/dome/` in `games/crime-or-die/src`.

## Where it stands

| Step               | State                                                                                |
| ------------------ | ------------------------------------------------------------------------------------ |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/em2nqpx8)                                   |
| 2. Grey table      | [Played](https://artifact.wijma.cloud/page/ko59y52y). The owner chose all three ways |
| 3. Standalone game | In develop since 2026-12-30. The owner has not played it yet                         |
| 4. Crime or Die    | [Built](../crime-or-die/casino.md#three-dice): each kind of house its own way        |

## What makes it different from Two Dice

At Two Dice you choose, and then the dice roll. Here they already lie there, and nobody knows what they show.
So the dome goes up die by die, and you can choose three times while the answer is under it.

## Three ways to play

The owner of the room chooses one, which dome it is, and when the evening is over.

|              | Open up                                              | Liar                                          | Streak                                     |
| ------------ | ---------------------------------------------------- | --------------------------------------------- | ------------------------------------------ |
| The question | Leave your money, or move it?                        | Is that true?                                 | Higher or lower than the last one?         |
| You play     | On one cloth, for who has the most                   | Against each other, for who is left           | All on the same dice, for points           |
| What you do  | Move all you have, for what it is worth at that time | Say at least how much lies there, or doubt it | Say it at once, or after one or two dice   |
| You are out  | Never: $100 for every round                          | Without hearts                                | At the first wrong one, until the next run |
| It ends      | After 5, 10, 15 or 20 rounds                         | After 1, 3 or 5 games                         | After 1, 3, 5 or 10 runs                   |

Each of them can also go on until all friends press "This was the evening".

## The lessons

One for every way to play, of about a minute (`school.ts`, `Lesson.tsx`). They are in the lobby ("New here?
Learn it in a minute") and in the menu. Who is alone and new is asked once, before the first shake.

- **You do it yourself,** at the real table with the real rules (`Table.tsx` is the same one). An arrow points
  at what the words are about, and time stands still as long as you read.
- **Whatever else you tap says why it is not that one,** and also when it is just as good.
- **Only the dice and what the computer players do are chosen.** The last words of every lesson say so.
- **Every number in the words is worked out,** and `school.test.ts` checks what they claim.

## Every bet is fair

What a dollar gives back, with the dollar itself. On average it is exactly a dollar, before the first die and
after every one: money that moves is worth the same on every field. `sicbo.test.ts` works it out.

| Field            | It wins when            | Gives back                                                         |
| ---------------- | ----------------------- | ------------------------------------------------------------------ |
| Small, Big       | 3 to 10, 11 to 18       | 2. Three the same is not special: that rule was only for the house |
| A total, 3 to 18 | They are that together  | From 8 for 10 and 11, to 216 for 3 and 18                          |
| A number         | At least one die has it | 2, 4 or 6 for one, two or three of them                            |
| 3 same           | All three are the same  | 36                                                                 |

## Liar and Streak, worked out

- **Liar, with the best play of four:** 3 to 3.5 people say something before somebody opens it, 28% is a lie,
  and who opens it is right in 6 of 10. Of the rounds, who always opens it loses 51%, who always lies 32%, who
  never opens it 29%, and who is honest and doubts what is unlikely 25%. 25% is even.
- **Streak:** 3, 2 and 1 points. With the best play a guess comes at once in 32%, after one die in 37% and
  after two in 31%, and a run has some 8 right ones.

## Nobody knows what lies there

- **The numbers are drawn on the host,** when somebody has let go of the dome (`shaken` in `game.ts`). They are
  in no view: `game.test.ts` puts other dice under the dome, and nothing on any page changes.
- **Who opens it gets the next one when they take hold of the dome,** and only that one. The others see it when
  it is open. After six seconds it opens by itself.
- **In Liar who looks has all three.** The others see the dome tip up on the other side.
- **A page shows one thing after the other** (`dome/play.ts`). The words, the money and the sounds come when the dome
  is up on that page, also when the host is further.

## With many

- **1 to 20 friends.** Computer players sit down until there are four, and the owner can change that. Each of
  the 19 has a habit: always Small, a lot of courage, a bad liar. They only know what a friend would know.
- **Everybody chooses at the same moment** in Open up and Streak. What the others chose you see when all are done.
- **Who looks on in Liar guesses along:** a lie, or true?
- **Nobody waits for ever.** The clock runs only when somebody waits for somebody else, and after two times
  nobody waits for them any more.
- **Liar is over when only computer players are left.**
