# What a scene costs

Measured on the machines of CI on 30 December 2026, for part L0 of the refactor. **Most of a scene is over before it begins.**

## The rule for a new scene

1. **5 to 10 seconds of the game. 15 at most,** and only when what happens needs it.
2. **2 pages:** player 1 does it, and player 0 looks on. A third only when they matter.
3. **Few scenes, rather than short ones.** One more scene costs as much as 28 more seconds of the game. What belongs together goes in one.
4. **A world that is there already:** `PLAIN`, also with `EMPTY`. Another one costs 2 seconds more in each process that plays it.
5. **`warm: true` saves 2 to 2.5 seconds,** but never with boats, islands, the harbour, people at work or stations. In doubt: cold.

## The numbers

One process, Node 24, with fingerprints. The lowest, the **middle** and the highest on six machines.

Milliseconds for one second of the game:

| Street                | 1 page          | 3 pages             |
| --------------------- | --------------- | ------------------- |
| Empty                 | 22, **35**, 44  | 48, **66**, 75      |
| Traffic and people    | 58, **76**, 82  | 114, **157**, 172   |
| Three cars, 3 stars   |                 | 148, **198**, 240   |

Fingerprints are half of that in traffic, and 40% in an empty street.

Seconds before anything happens:

| What                                     | Seconds             |
| ---------------------------------------- | ------------------- |
| A process starts                         | 2.3, **2.8**, 2.9   |
| Making the map, once for each world      | 1.6, **2.2**, 2.2   |
| A cold scene                             | 2.0, **3.2**, 3.8   |
| A warm scene, 1 page                     | 0.5, **0.6**, 0.7   |
| A warm scene, 3 pages                    | 0.9, **1.2**, 1.9   |
| The first warm scene of a city, 1 page   | 2.6, **3.5**, 3.6   |

Megabytes for one second of the game:

| Street             | 1 page, raw | gzipped | 3 pages, raw | gzipped |
| ------------------ | ----------- | ------- | ------------ | ------- |
| Empty              | 0.21        | 0.04    | 0.42         | 0.08    |
| Traffic and people | 0.86        | 0.12    | 1.69         | 0.21    |

**Processes side by side,** on one machine with 4 threads on 2 real cores:

| Processes | Each is slower by | Work done together |
| --------- | ----------------- | ------------------ |
| 1         |                   | 1                  |
| 2         | 1.2 times         | 1.6                |
| 3         | 1.7 times         | 1.7                |

## What the lock takes

37 scenes, 374 seconds of the game, all cold. All but one in the same city. Time to play and compare:

|                                     | These numbers say    | It really takes      | Runs |
| ----------------------------------- | -------------------- | -------------------- | ---- |
| Both sides, 4 processes             | 2:34, **3:09**, 3:31 | 2:29, **4:05**, 4:24 | 22   |
| Films of the base kept, 2 processes | 1:23, **1:42**, 1:54 | 2:15                 | 1    |

The whole job, with checkout and install: 2:51, **4:29**, 4:56 for both sides, and 2:39 with films that were kept. So **3 minutes
does not fit when both sides are played.**

The prediction is about a quarter too low. Two reasons:

- Real scenes do more: on a desktop a second of theirs costs about 1.4 times one of the street with traffic.
- Four processes at once were never measured. The table takes them from three.

## How to make it shorter

On a desktop the 37 scenes take 174 seconds: **121 before they begin, and 53 to play.** That decides the order:

| Way                                          | The middle run of 4:05 becomes      | Costs                                    |
| -------------------------------------------- | ----------------------------------- | ---------------------------------------- |
| **Films of `develop` reused**                | About 2:15                          | One machine for 2:40 after every merge   |
| More processes on the same machine           | No gain: four already share 2 cores | Memory                                   |
| A machine for each side                      | About 2:15 too                      | A second machine for every pull request  |
| Shorter `day`, `night` and `jobs`            | 4:00 at best                        | They say less                            |

- **First: films of `develop`.** Today a pull request nearly always plays its base: 22 of 23 runs. GitHub only gives the films
  that one pull request keeps to that same pull request, and every merge makes another base. Films that a run on `develop` keeps
  are there for all of them. The key is the same, unless a pull request changes a scene or the kit. One that opens before that run
  is ready still plays both sides.
- **Then, if it has to be less: what happens before a scene begins.** Half a second less there saves as much as 4 seconds of the game
  less in every scene.
- **`day` and `night` look slow in the log, but are not.** The pull request plays from the last scene to the first, so those two are
  the first of their process and make the city as well. On the base `example/crash` and `road/steal` do that. In play, `day`,
  `night` and `jobs` together are 8 of the 174 seconds.

## How it was measured

- [Run 52797353190](https://github.com/ianwijma/games/actions/runs/52797353190), both attempts, on three machines each. `cost.mjs`
  ran beside the tests in a file that is gone again, and waited until its machine did nothing else.
- The lock: the 23 green runs with all 37 scenes and no extra play, of 19:43 to 21:27 UTC on that day. The one with films that were
  kept is run 52841103771.
- **Memory:** in those runs `cost.mjs` did not pause between scenes, so every town stayed in memory (3.3 GB). It does now. For
  its 14 scenes that made no difference in time on a desktop. In a longer process it does: part L2 went from 106-111 to 85-90 seconds
  for 17 scenes with a pause in `play.mjs`. So without one, times of late scenes are too high.

Measure again, in `games/crime-or-die`, in about a minute:

```sh
node --max-semi-space-size=64 src/scenes/cost.mjs
```

It is no part of the tests. A desktop is a bit quicker than CI, so only compare numbers of the same machine.
