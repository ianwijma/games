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

| Street              | 1 page         | 3 pages           |
| ------------------- | -------------- | ----------------- |
| Empty               | 22, **35**, 44 | 48, **66**, 75    |
| Traffic and people  | 58, **76**, 82 | 114, **157**, 172 |
| Three cars, 3 stars |                | 148, **198**, 240 |

Fingerprints are half of that in traffic, and 40% in an empty street.

Seconds before anything happens:

| What                                   | Seconds           |
| -------------------------------------- | ----------------- |
| A process starts                       | 2.3, **2.8**, 2.9 |
| Making the map, once for each world    | 1.6, **2.2**, 2.2 |
| A cold scene                           | 2.0, **3.2**, 3.8 |
| A warm scene, 1 page                   | 0.5, **0.6**, 0.7 |
| A warm scene, 3 pages                  | 0.9, **1.2**, 1.9 |
| The first warm scene of a city, 1 page | 2.6, **3.5**, 3.6 |

Megabytes for one second of the game:

| Street             | 1 page, raw | gzipped | 3 pages, raw | gzipped |
| ------------------ | ----------- | ------- | ------------ | ------- |
| Empty              | 0.21        | 0.04    | 0.42         | 0.08    |
| Traffic and people | 0.86        | 0.12    | 1.69         | 0.21    |

That is over 6 seconds. A town fills up while it plays, so over 10 seconds 3 pages are 0.48 and 1.77, gzipped 0.09 and 0.22.

**Processes side by side** that share a machine with 4 threads on 2 real cores. The middle of the same six machines:

| Processes | Each is slower by | Work done together |
| --------- | ----------------- | ------------------ |
| 1         |                   | 1                  |
| 2         | 1.2 times         | 1.6                |
| 3         | 1.7 times         | 1.7                |

## What the lock takes

37 scenes, 374 seconds of the game, all cold. All but one in the same city. Time to play and compare:

|                                     | These numbers say    | It really takes      | Runs | The whole job |
| ----------------------------------- | -------------------- | -------------------- | ---- | ------------- |
| Both sides, 4 processes, quick runs | 2:34, **3:09**, 3:31 | 2:29, **2:49**, 3:15 | 10   | 2:51 to 3:44  |
| Both sides, 4 processes, slow runs  | the same             | 4:04, **4:09**, 4:24 | 12   | 4:29 to 4:56  |
| Films of the base kept, 2 processes | 1:23, **1:42**, 1:54 | 2:15                 | 1    | 2:39          |

- **The runs fall in two groups, with nothing in between.** It has to be the machine: the scenes were the same. The log does not
  say which kind it was, also not for the one run with films that were kept.
- **3 minutes does not fit when both sides are played:** the whole job made it in 4 of the 22 runs.
- **The prediction is right for the quick runs and a minute too low for the slow ones.** Four processes at once were never
  measured, the table takes them from three. And real scenes do more: on a desktop a second of theirs costs about 1.4 times one of the
  street with traffic.

## How to make it shorter

On a desktop the 37 scenes take 174 seconds: **121 before they begin, and 53 to play.** That decides the order:

| Way                                | What it saves                                                | Costs                                        |
| ---------------------------------- | ------------------------------------------------------------ | -------------------------------------------- |
| **Films of `develop` reused**      | About 1:50 on a slow machine, well under 1:00 on a quick one | One machine for about 2:40 after every merge |
| A machine for each side            | The same                                                     | A second machine for every pull request      |
| More processes on the same machine | Nothing on a slow machine, perhaps a bit on a quick one      | Memory                                       |
| Shorter `day`, `night` and `jobs`  | 10 seconds at best                                           | They say less                                |

All of this is worked out, and none of it was tried.

- **First: films of `develop`.** Today a pull request nearly always plays its base: 22 of 23 runs. GitHub only gives the films
  that one pull request keeps to that same pull request, and every merge makes another base. Films that a run on `develop` keeps
  are there for all of them.
  - **It needs a new job on `develop`:** the job `scenes` only runs on pull requests.
  - **The lock stays as strict** when that job writes its films and their `made.json` through `playBase` of
    `scripts/scenes-compare.mjs`, and `keptIn` there stays the judge of whether they are right. No films yet, or wrong ones, means that
    both sides play. Never green without a comparison.
  - **It does not help a pull request that changes any file in this folder but `.md`, `.test.ts` and `door.ts`:** `madeOf` counts
    all others, also `cost.mjs`, `play-long.mjs` and `pictures/`. One that opens before that job is ready plays both sides too.
- **More processes:** in the slow runs a scene took about 85% longer with four processes than in the run with two, so there the
  machine is full. In the quick runs that was only 10 to 45%, so those may have some room left. Nobody measured more than four.
- **Then, if it has to be less: what happens before a scene begins.** Half a second less there saves as much as 4 seconds of the game
  less in every scene.
- **`day` and `night` look slow in the log, but are not.** The pull request plays from the last scene to the first, so those two are
  the first of their process and make the city as well. On the base `example/crash` and `road/steal` do that. In play, `day`,
  `night` and `jobs` together are 8 of the 174 seconds.

## How it was measured

- [Run 52797353190](https://github.com/ianwijma/games/actions/runs/52797353190), both attempts, on three machines each, at
  commit `daf99b49` with `--seconds 6`. The megabytes are the same with the kit of `407fcc62`. `cost.mjs` ran
  beside the tests in a file that is gone again, and waited until its machine did nothing else.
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
