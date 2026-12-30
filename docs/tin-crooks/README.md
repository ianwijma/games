# Tin Crooks

Six wind-up tin crooks run to a car, a tin cop comes after them, and you want one of them to win. A game of
its own first, and later the race machines in the casinos and slot halls of Crime or Die.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part: `packages/race`. The game: `games/tin-crooks`. The machines in Crime or Die:
  [casino.md](../crime-or-die/casino.md#tin-crooks-a-race).

## Where it stands

| Step               | State                                                |
| ------------------ | ---------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/tbg0le0h)   |
| 2. Grey race       | [Played](https://artifact.wijma.cloud/page/a6js48k3) |
| 3. Standalone game | Built, played, and the owner loves it                |
| 4. Crime or Die    | Built, and waits for the owner to play it            |

## An evening

Everybody chooses at the same moment, and when all are ready they run. The owner of the room chooses in the
lobby (`config.ts`) what you do then, and how it is won.

| Way to play      | What you do                                                                         | What it brings                            |
| ---------------- | ----------------------------------------------------------------------------------- | ----------------------------------------- |
| **Jump over**    | Bet on one. While they run, jump to another one, or take your money                 | Exactly what it is worth at the next tick |
| **The key**      | One is yours. You wind it: tight is fast, too tight breaks. Halfway you do it again | $300, $150 and $50 for the first three    |
| **Dirty tricks** | Bet in secret. Then three tricks: a banana for another one, an extra turn for yours | The price of before the race              |

| How it is won              | When                                                                           |
| -------------------------- | ------------------------------------------------------------------------------ |
| The most money             | After 5, 10 or 15 races. The last one has three times the money                |
| The first with enough      | Somebody has the sum that was chosen                                           |
| All of you against the cop | All friends together have the sum before the last race is over. Not in The key |
| Nobody                     | It goes on until the owner goes back to the lobby                              |

- **In The key six crooks need six hands.** Computer players take the crooks without a friend. With more than
  six friends you share one, and all turn the same key.
- **With many of you there are fewer tricks:** three each up to six, two up to ten, and one above that.
- **On a wide screen** you see the race from the side.

## The tutorial

In the lobby ("New here? Learn it in one race") and in the menu of the game. One short race for every way to
play, beginning with the one that is chosen (`school.ts`, `Lesson.tsx`).

- **The race stands still at the moments that matter,** an arrow points at what the words are about, and you do
  it yourself. Whatever else you tap says why it is not that one.
- **They are real races with the real rules.** Only the track and the luck were chosen, so that the story
  happens: yours is in front, it falls, and the one you jump to wins.
- **Every number is worked out,** and the tests check what the words claim.
- **The arrow and the bubble are shared** with Fast Poker: `Pointer` in `@games/react`.

## The race

- **It is really run.** Every tick of 0.4 seconds each crook makes a step that is drawn from known chances.
  Nobody is steered to a result that was drawn before.
- **So the chance of everybody is exact at every moment,** also halfway and after a banana. A bet can change
  hands for a fair price while they run.
- **Every change has a reason that you see:** a rope, water, marbles, or a spring with a wild moment. They
  get bigger near the end.
- **What they are known for is in their chances.** Quiet Carl really saves it for the end.
- **The cop is real.** Whoever is too slow is caught, and is out.
- **No physics engine.** The chances have to be exact, and movement is enough for the eye.

## In a room

- **Only luck and deeds are sent:** one number for every tick, and what people did. Every page makes the same
  race of it (`replay`).
- **The luck of a tick is drawn about a second and a half before it is seen,** two ticks at a time. Somebody
  who reads the messages of the relay knows that much more, and no further. Nobody knows the end.
- **The page never tells what is there already:** no price, no sound and no word comes from a tick that is
  not on the screen yet. The computer players also only see what is on the screen.
- **What you do counts from the next tick.** Your own turns of the key are there at once, and the room
  confirms them.
- **In Dirty tricks a view has only your own bet** until the race is over.

## Numbers

### How early somebody can know who wins

How often a good watcher is right. Today: a small model that learned from 6,000 races and guessed in 3,000
others. New: the mean of the best chance, in 1,600 races.

| Seconds before the end | Crime or Die today | New |
| ---------------------- | ------------------ | --- |
| 24                     | Not begun yet      | 38% |
| 16                     | Not begun yet      | 47% |
| 9                      | 71%                | 57% |
| 5                      | 75%                | 68% |
| 3                      | 72%                | 74% |
| 2                      | 76%                | 83% |
| 1                      | 89%                | 95% |

**Today it is known after one second:** the winner is made to come from behind, so who is last after one
second wins 66% of the races.

### What a race is like

1,600 races of the normal length.

| What                                                 | How often  |
| ---------------------------------------------------- | ---------- |
| How long                                             | 25 to 30 s |
| Falls                                                | 5.0        |
| Somebody else in front                               | 3.6 times  |
| Caught by the cop                                    | 0.8        |
| The winner fell at least once                        | 48%        |
| The winner was not in front 3 seconds before the end | 30%        |
| The chance of one crook, before the race             | 3% to 45%  |

### Is it fair?

8,000 races, one look at the chances in each.

| Chance     | Expected to win | Won   |
| ---------- | --------------- | ----- |
| Under 1%   | 12.3            | 13    |
| 1% to 3%   | 75.3            | 88    |
| 3% to 6%   | 244.1           | 235   |
| 6% to 12%  | 924.1           | 946   |
| 12% to 25% | 2,602.6         | 2,604 |
| 25% to 50% | 2,855.7         | 2,832 |
| Over 50%   | 1,285.6         | 1,282 |

In 6,000 races a dollar that always jumps to the best one brings $1.003, give or take 0.034, and one that is
taken as soon as it is doubled $1.002, give or take 0.043.

### The key

1,500 races, one person against five computer players. Measured with the grey race, which has the same
numbers.

| How they wind                     | First | Caught |
| --------------------------------- | ----- | ------ |
| Two turns into the creaking       | 33%   | 6%     |
| Stops when it creaks              | 22%   | 14%    |
| As the computer                   | 18%   | 18%    |
| Until it is empty, and then again | 15%   | 27%    |
| Always twenty turns               | 26%   | 48%    |
| Careful: ten turns                | 0%    | 63%    |

### Together against the cop

100 evenings of five races. The sum is 90% of what a fair evening brings, and 110% with tricks.

| How they play                             | They made it |
| ----------------------------------------- | ------------ |
| Jump over, but nobody jumps               | 44%          |
| Jump over, and the money home when double | 51%          |
| Dirty tricks, at random                   | 38%          |
