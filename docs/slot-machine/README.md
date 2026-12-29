# Slot machine

A machine with drums and a heavy lever, and something to decide. A game of its own first, and later
the slot machines of Crime or Die. Both will use the same drums, lever and sound.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part will be `packages/wheels`, with roulette. The game will be `games/slot-machine`.
  Neither exists yet.

## Where it stands

| Step               | State                                                |
| ------------------ | ---------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/pyfdfumz)   |
| 2. Grey machine    | [To play](https://artifact.wijma.cloud/page/8cll0e6n) |
| 3. Standalone game | After the owner chose one of the three               |
| 4. Crime or Die    | When the owner is happy with the standalone game     |

## Three ways to play

A slot machine is thin because you decide nothing: you pull, and then you only wait. The grey machine
has three answers to that.

| Game  | You play with | In short                                                                           |
| ----- | ------------- | ---------------------------------------------------------------------------------- |
| Card  | Your head     | Five drums, nine tasks, nine turns. Pull, hold what you like, pull again, tick one |
| Stop  | Your hand     | One minute. You stop every drum yourself, exactly where you tap                    |
| Build | A plan        | Between rounds you paste signs on your own drums. Every round asks for more        |

## Numbers

Bots with the real rules, 200 to 3,000 games each.

| Card                      | Coins | Squares | Full card |
| ------------------------- | ----- | ------- | --------- |
| Pull and take what comes  | 59    | 4.2     | 0%        |
| Hold anything             | 113   | 5.7     | 0.1%      |
| Always hold what is alike | 173   | 6.9     | 3%        |
| Think, without a nudge    | 217   | 7.4     | 10%       |
| Think                     | 317   | 8.4     | 47%       |

| Stop: how far off you tap | Coins in a minute | Fastest drums     |
| ------------------------- | ----------------- | ----------------- |
| 90 ms                     | 72                | 6 signs a second  |
| 60 ms                     | 108               | 8 signs a second  |
| 40 ms                     | 139               | 11 signs a second |
| 25 ms                     | 170               | 17 signs a second |

| Build                 | Past round 3 | Past round 6 | All 8 |
| --------------------- | ------------ | ------------ | ----- |
| Paste anything        | 36%          | 0%           | 0%    |
| Always the best place | 91%          | 46%          | 21%   |

- **Measure a rule before you keep it.** With a nudge in every turn, 85% of the cards of a perfect
  player were full. With lives in place of a clock, waiting for stars was always best in Stop.
- **A task for the card needs a known chance.** `numbers.sh tasks` works out exactly how often each
  one succeeds for somebody who plays perfectly.

## How a drum turns

A pure function of time, without physics: a small jolt back, up to speed in 0.2 seconds, and then it
locks. It was checked with 8,000 turns: no jumps, and always on the right sign.

- **Drawn before:** its speed is changed a little so that it comes out exactly on the drawn place.
- **Stopped by a tap:** it locks on the sign that was on the line in the picture that the player saw,
  45 ms before the tap. At the highest speed it can go back almost two signs for that.
- **Coins** know where they will lie before they fall: a throw and two small jumps.

## Fair play

- Every place on a drum comes up as often as any other. What you see on it is what the chances are.
- Two the same is pure luck. Nothing slows down or gets louder for it.
- There is no bet, so no loss can look like a win. Coins are only the score, and you never need any.
- Nothing plays by itself, and every game ends after a few minutes.
