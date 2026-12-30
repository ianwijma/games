# Tin Crooks

Six wind-up tin crooks run to a car, a tin cop comes after them, and you want one of them to win. A game of
its own first, and later the race machines in the casinos and slot halls of Crime or Die.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part: `packages/race`.

## Where it stands

| Step               | State                                                                       |
| ------------------ | --------------------------------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/tbg0le0h)                          |
| 2. Grey race       | [To be played by the owner](https://artifact.wijma.cloud/page/a6js48k3)     |
| 3. Standalone game | After the grey race                                                         |
| 4. Crime or Die    | After the owner is happy with the standalone game                           |

## The race

- **It is really run.** Every tick of 0.4 seconds each crook makes a step that is drawn from known chances.
  Nobody is steered to a result that was drawn before.
- **So the chance of everybody is exact at every moment,** also halfway and after a banana. A bet can change
  hands for a fair price while they run.
- **Every change has a reason that you see:** a rope, water, marbles, or a spring with a wild moment. They
  get bigger near the end.
- **What they are known for is in their chances.** Quiet Carl really saves it for the end.
- **The cop is real.** Whoever is too slow is caught, and is out.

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

| What                                                 | How often    |
| ---------------------------------------------------- | ------------ |
| How long                                             | 25 to 30 s   |
| Falls                                                | 5.0          |
| Somebody else in front                               | 3.6 times    |
| Caught by the cop                                    | 0.8          |
| The winner fell at least once                        | 48%          |
| The winner was not in front 3 seconds before the end | 30%          |
| The chance of one crook, before the race             | 3% to 45%    |

### Physics

None. The chances have to be exact, and movement is enough for the eye.

## Three things to do, in the grey race

| Way              | What you do                                                                  | Fair?                                                              |
| ---------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **Jump over**    | Bet on one, and jump to another one while they run, or take your money       | Exactly. A jump goes at the price of the next tick                 |
| **The key**      | One is yours. You wind it: tight is fast, too tight breaks. Halfway again    | Skill. A computer player wins 18%, somebody who listens well 33%   |
| **Dirty tricks** | Bet in secret, and then three tricks: a banana, or an extra turn for your own | Everybody has as many tricks. The price is that of before the race |
