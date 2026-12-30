# Bonk a Cop

Policemen climb out of nine holes, and a soft hammer comes down on them. A game of its own, and the
hammer game in the arcades of Crime or Die. Both use the same rules, movement, drawing and sound.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part: [`packages/bonk`](../../packages/bonk/README.md). The game: `games/bonk-a-cop`.
- Records, goals and the shelf: `packages/react/src/solo`, for every game of short rounds that you play
  alone. It came out of No Brakes, which moves over to it later.

## Where it stands

| Step               | State                                                                            |
| ------------------ | -------------------------------------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/s59rk1vv)                               |
| 2. Grey test       | [Played](https://artifact.wijma.cloud/page/t5t8rv9x)                             |
| 3. Standalone game | Built, played and good. A beta on the homepage                                   |
| 4. Crime or Die    | Built, see [arcade.md](../crime-or-die/arcade.md#bonk-a-cop). The owner plays it |

## The game

| Part           | What it does                                                                                               |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| A bonk         | Worth 10, 20, 50 or 100: the higher he climbed, the more. A number and a ring around his hole say how much |
| Who gets out   | Costs a heart. You have three, and everybody else falls back for a moment. There is no clock               |
| At 100         | All others slip down a bit. So waiting is dangerous, and it is also what saves you                         |
| A helmet       | Two bonks                                                                                                  |
| A gold cap     | Worth twice, and as long as he is out all others climb faster                                              |
| The nurse      | Let her out: she gives a heart back. Hit her, and it costs 100. She comes mostly when you miss a heart     |
| The big button | 50 loads it by one and 100 by two. At eight it hits everybody at once, for what they are worth             |
| The bulbs      | Fill up to your record while you play, and run around when you beat it                                     |
| First round    | An arrow says to wait, then "Now!", and then not to hit the nurse                                          |
| Round of today | The same throws of the dice for everybody, all day, with a best of its own. Who is still out is up to you  |
| Goals          | Three at a time, always in the same order. Each adds heads to what you bonked                              |
| The shelf      | 24 hammers, 22 hats and 8 machines. They come by bonking heads in all, and they only change look and sound |
| Your game      | Stays in the browser                                                                                       |

Keys: Q W E, A S D and Z X C as the holes lie, or a block of numbers. Space is the big button, Escape rests.
In a preview the shelf has a switch that unlocks everything, for whoever tries it.

## What the grey test changed

The owner played four rounds on an iPhone, all of them "Let them come". The best one: 67 seconds, 108
bonks, 2,510 points.

| What happened                                 | Why                                                          | Now                                                                                               |
| --------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| The nurse was hit 9 times                     | At first only her cap was out, and it looked like the others | She shows her whole face at once, hums, and has a heart. A tap that was on its way does not count |
| 95 of 108 bonks were for 10 or 20             | Nothing showed what waiting gives                            | A number above his head, a ring that fills up, and a lesson that lets you wait once               |
| Taps landed 16 to 23 pixels beside the middle | The holes are 120 pixels apart                               | Nothing: that is close enough                                                                     |
| 6.6 ms for a picture                          |                                                              | Nothing: 16 is enough for 60 a second                                                             |

## How hard it is

Measured with three players by the computer (`packages/bonk/src/bot.ts`), 50 rounds each. `first` was set
after that real round.

|                      | The first time | When you know it | Somebody good |
| -------------------- | -------------- | ---------------- | ------------- |
| Seconds              | 60             | 108              | 143           |
| Points               | 2,230          | 7,565            | 16,435        |
| Heads                | 79             | 177              | 260           |
| Times the big button | 1.3            | 4.1              | 12            |

- **Waiting pays, up to a point.** The same player had 6,420 points when it hit at once, 8,625 when it
  waited until they were 70% out, and 4,685 when it waited for the very last moment.

## Not checked yet

- How it sounds to an ear, and how this version plays on a real phone. A computer played it, with fingers by
  the computer.
