# Crime or Die: jobs for the whole group

Feedback 210 to 213 (P41 to P44): jobs that need the whole group and pay well. The plan comes from the
[research](research/51-group-jobs.md), with 19 ideas in it.

## Parts

| #   | Part                                                                               | State |
| --- | ---------------------------------------------------------------------------------- | ----- |
| 1   | The app, the pay, and **Slow Money**: rob a cash van that drives 30                | Built |
| 2   | **Snow Day**: empty a drug warehouse with a van (feedback 212 and 213)             | Next  |
| 3   | **Swing Shift**: find the right container and lift it                              | Later |
| 4   | **Ship Happens**: take over a container ship (feedback 211). First boats you steer | Later |

## How a job begins

1. **The app "Odd Jobs" on the phone** has a card for every job: what it is, how long it takes, who comes for the noise, and
   what it pays.
2. **"Ask who is in"** puts a question on the screen of everybody else, with one button to join.
3. **It begins** when everybody is in. Or after 40 seconds with who is in by then, or when one of them presses "Go".
4. **With two or more** (row 377). Who comes later can still join. Who leaves does not stop it for the others.
5. **One line at the top** says what to do now, in at most 8 words. Both maps show where.

## Pay

| Rule                    | How it is                                                                              |
| ----------------------- | -------------------------------------------------------------------------------------- |
| **How much** (row 378)  | All of it together is 45% of today's quota. Enough is a bit more than half of that     |
| **Free roam**           | The same, as if it were day 1 for so many players                                      |
| **Who gets it**         | Everybody in the job the same, at once with every sack that arrives, wherever they are |
| **How often** (row 379) | Two a day, and the second pays 60%. In free roam as often as you like, after 2 minutes |
| **Then**                | It is cash in your bag. It still has to go to the bank                                 |

| Players on day 1 | Quota   | Enough | All of it | A sack, for each of you |
| ---------------- | ------- | ------ | --------- | ----------------------- |
| 2                | $6,250  | $1,600 | $2,800    | $200                    |
| 4                | $8,750  | $2,640 | $3,960    | $110                    |
| 8                | $13,750 | $3,840 | $6,240    | $60                     |

## Slow Money

A Vaultline drives round a bank at 30 km/h. It is a real van between the other cars.

| Step       | What you do                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------------------------------- |
| **Find**   | It is on both maps, 190 metres away or more                                                                     |
| **Stop**   | Put a car across the road: it brakes, waits, and gives up when one of you is close. Or shoot its engine to bits |
| **Guards** | As many as you are, five at most. They get out and shoot, never more than two at the same person                |
| **Open**   | Hold the button at the back door: 8 seconds, or 4 with two of you                                               |
| **Load**   | One sack at a time, by hand, into any car without a driver                                                      |
| **Bring**  | To the chop shop on your map, the closest one that is at least 260 metres away                                  |

| Players | Sacks | Enough | Guards |
| ------- | ----- | ------ | ------ |
| 2       | 7     | 4      | 2      |
| 3       | 8     | 5      | 3      |
| 4       | 9     | 6      | 4      |
| 8       | 13    | 8      | 5      |

- **With a sack on your back** you walk, and you cannot fight (row 381). When you go down it falls, and somebody else can take it.
- **Five sacks fit in a car,** and all of them in a van, a lorry or a bus.
- **Or take the whole van.** With all guards down and the door open it is yours to drive. But the door does not shut any more, so
  in every sharp bend a sack falls out.
- **The alarm** goes when the door opens, or 10 seconds after the van stands. That is a call to the police as every other one.
- **It is lost** when it burns, sinks, is sold with the car, or lies somewhere for 90 seconds with nobody of you around.

## When something goes wrong

| What                          | What happens                                                      |
| ----------------------------- | ----------------------------------------------------------------- |
| Somebody leaves or is gone    | Their sack falls, and the others go on and share the rest         |
| Everybody leaves the job      | It is over, and counts as one of today                            |
| The day ends                  | It is over. What you brought is yours                             |
| The page of the owner reloads | It is over (row 382). A save only knows how many there were today |
| It takes twelve minutes       | It is over                                                        |

## Not there yet

- **Three cards every morning,** from a longer list. There is one job now, so there is nothing to pick from.
- **Less pay with heat** at the drop-off. The research says 10% less for each light. Now it makes no difference.
- **More guards on a harder world.** Row 53 says that the difficulty only changes the quota.
- **A card at the end** with who lost the most sacks. Now one line says what you brought.
- **A job in a save.** For that the van, the guards and the sacks have to be in it too.

## For who builds the next one

- `play/jobs.ts` has everything that is the same for every job: the crew, the pay, the clock. A job is a class that says it is
  `Running`, as `play/cashvan.ts` does, and a card in `JOBS`.
- `play/guards.ts` has a guard who shoots. It is somebody of the street with a uniform, so nothing new goes over the wire.
- Only the town on the owner's device runs a job. Every page hears what it may see with `job` in `room/wire.ts`: marks, what
  lies there, how far the door is, and what the button does.
- `room/oddjobs.tsx` has the app and the line at the top, `draw/jobs.ts` the sacks and the rings.
- In a test version the app has a button "Alone, as a test".
