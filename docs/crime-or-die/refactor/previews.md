# The two previews of the refactor

Decisions 9, 10 and 11: the owner plays twice, the work goes on meanwhile, and what they find gets a follow-up
pull request.

## Preview 1: the hubs are cut (part W1)

- **The commit:** 7e932a207aba64281746811b2c2ee3611be7fb37 on `develop`, of 2027-01-01. This file is the only
  thing that the preview has more.
- **What to try, 15 minutes, with a guest:** drive, shoot, a shop, a casino game, a boat. Also on a phone, and
  the map maker. Nothing should look, sound or feel different: is anything plainly broken?

| File                | Before stage 4 | Now   |
| ------------------- | -------------- | ----- |
| `play/town.ts`      | 3,324          | 1,428 |
| `play/world.ts`     | 2,771          | 1,092 |
| `draw/view.ts`      | 2,066          | 413   |
| `room/mirror.ts`    | 1,917          | 1,141 |
| `room/city.ts`      | 1,884          | 742   |
| `designer/play.tsx` | 1,089          | 170   |
| `room/game.ts`      | 880            | 599   |
| `room/page.ts`      | 442            | 418   |

**What says that the game is the same:**

- **The long evening and the bots:** played again on this code, the same as `develop` three merges earlier. From the
  commit before stage 4 (a0e3a38a) on, every one that ran on `develop` was compared with the last green one: 105
  runs, each the same in all nine long scenes. They are a chain, because the scenes of today cannot be played on
  code that old.
- **Directly too:** both versions played the long evening, and at its end all 316,883 values of the old game are the same in the new one. It only has five more, because the scenes write down the buttons on the screen since.
- **The pictures and the short scenes:** the same in every pull request of the stage.
- **One old bug shows in them, before and after:** #281, a fire with a broken time.

**The speed,** both versions in turns in processes of their own, 18 times each, the quickest time of every step:

| One step, in milliseconds  | Before | Now   | Difference |
| -------------------------- | ------ | ----- | ---------- |
| The host                   | 1.693  | 1.697 | +0.3%      |
| The host makes a message   | 0.144  | 0.145 | +0.4%      |
| The page of a guest        | 0.371  | 0.381 | +2.5%      |
| A guest takes in a message | 0.197  | 0.203 | +2.7%      |

The machine was busy, and the old version differs up to 1.8% from itself. The limit is 5%.

### What the owner found

Played on 2027-01-01, a quick test: "it looks working", and the work may go on. Nothing to repair.

## Preview 2: every feature has its place (part P2)

- **The commit:** 01ce94f4ce1dc50aa85507ace46efbab727ccb5b on `develop`, of 2027-01-02. This chapter is the only thing that the preview
  has more. From here on only tests and documents change.
- **What to try, 20 minutes, with a guest, and with the sound on:** no machine can hear the sound.

| Minutes | Do                                                                                | Listen and look for                                                    |
| ------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 5       | Drive, crash, a few weapons, a grenade, a burning bottle                          | The engine, shots, glass, fire                                         |
| 5       | Get wanted until the helicopter comes, set off an alarm, and get arrested or hurt | The rotor, the siren, the alarm. The black screen, the bed or the cell |
| 4       | A casino: one table and one machine. And an arcade                                | Coins, cards, the wheel, the money                                     |
| 3       | A boat or the harbour, and a tram or the metro                                    | Water, the horn, the doors                                             |
| 3       | A day with a quota: the morning, a job, the report at night                       | The bells, the money, what the board says                              |

**Known, and not of the refactor:** for a guest a burning bottle can break again and again (#693), and the map maker's "Save as level…"
gives no file (#558).

### What the owner found

Played on 2027-01-02: small things only, and the preview counts as done (decision 45). Each one is compared with release 0.7.0, the last
one from before the refactor. What the refactor did is repaired before it is called done, and the rest after it.

| What                                                                       | The refactor's fault                                                |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Drive into the side of a moving train, and the car flies off and burns     | No. `takesAlong` in `play/tracks.ts` is the same, word for word     |
| The police lose you at once when you get away                              | No. That is decision 58 of the game. A cooldown there is a wish now |
| A car that goes down the tracks of the train looks as if it is upside down | No. It does the same on the site from before the refactor           |
| A shot in a police station, and everybody in the building looks at you     | No. The same shot has the same answer in 0.7.0, line by line        |
| Police who cannot reach you walk through a wall                            | No. Every step of the same chases is the same in 0.7.0              |
| From heat 3 on some police still come as if to arrest you                  | No. The same chases, and in 0.7.0 no more than two of them shoot    |

Each has an issue and a row in [feedback.md](../feedback.md), from 362 on.
