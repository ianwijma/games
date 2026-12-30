# Bonk a Cop

Policemen pop up out of nine holes, and a soft hammer comes down on them. A game of its own first, and
later the hammer game in the arcades of Crime or Die. Both use the same rules, movement, drawing and
sound.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part: [`packages/bonk`](../../packages/bonk/README.md).

## Where it stands

| Step               | State                                                 |
| ------------------ | ----------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/s59rk1vv)    |
| 2. Grey test       | [To play](https://artifact.wijma.cloud/page/t5t8rv9x) |
| 3. Standalone game | After the grey test                                   |
| 4. Crime or Die    | After the standalone game                             |

## Three ways to play, in the grey test

| Way           | What you do                                                                                          | How it ends           |
| ------------- | ---------------------------------------------------------------------------------------------------- | --------------------- |
| Let them come | They climb out slowly, all at once. Higher is worth more: 10, 20, 50, 100. Who gets out costs you    | Three hearts are gone |
| Quick hands   | Hit what comes up: one, two at once, a row, a helmet, a nurse in between. A row counts up to 5 times | After 30 seconds      |
| On the beat   | They jump up on the music, and every bonk plays the next note                                        | When the tune is over |

## How hard it is

Measured with three players by the computer (`packages/bonk/src/bot.ts`), at normal speed. How fast a
person finds one of nine places is a guess, because no study was found.

| Way                                   | The first time | When you know it | Somebody good |
| ------------------------------------- | -------------- | ---------------- | ------------- |
| Let them come: seconds                | 74             | 109              | 140           |
| Quick hands: heads that they hit      | 73%            | 95%              | 100%          |
| On the beat: notes that they hit      | 83%            | 90%              | 99%           |
| Today in Crime or Die: heads they hit | 81%            | 95%              | 98%           |

- **Today's version runs out.** Soon you hit nearly all of them, and there is nothing to choose.
- **Waiting pays, up to a point.** The same player had 9,100 points when it hit at once, 12,500 when it
  waited until they were four fifths out, and 9,300 when it waited for the very last moment.

## Not checked yet

- A real phone, and how it sounds to an ear. A computer played it with fingers by the computer.
- "On the beat" with a wireless speaker, that is late. The game learns how late, but nobody tried that.
