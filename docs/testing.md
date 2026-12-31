# Tests on CI

How the tests run on GitHub, why it is like this, and how to keep it fast.

**The goal:** a pull request has its answer within 10 minutes, on as few machines as possible.

## Machines are what runs out

The account gets **20 jobs at once, for all of its repositories together**. In December 2026 one push
took 8 of them for tests and up to 4 for the preview. On busy days about 30 jobs waited, and the queue took
as long as the tests. So another machine is not free speed: somebody else waits for it. First make the work
less.

| Workflow                    | Machines | On a pull request                                                                                                              | After a merge, before a release |
| --------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| `ci.yml`                    | 1        | Always: lint and checks. Types, tests and build: all, or with only games and documents changed, those games and what uses them | Always                          |
| `crime-or-die.yml`          | 6        | One of a few seconds always, to decide. The other five when it changes something that game is built from                       | Four, called by `ci.yml`        |
| `crime-or-die-pictures.yml` | 2        | One of a few seconds always, to decide. The other one when it can change what that game looks like                             | Never                           |
| `engines.yml`               | 3        | When it changes a Rust engine                                                                                                  | Always, called by `ci.yml`      |
| `long-evening.yml`          | 1        | Never: [it plays Crime or Die for too long](../games/crime-or-die/src/scenes/long.md)                                          | After a merge, on its own       |

- `Images` and releases wait for `CI`, so for all of it.
- A new push to a pull request cancels its older run.
- **On `develop` a started run always finishes.** Other runs wait for it, and of those only the last one GitHub queued
  runs. It tests the code as it is at its own commit, with all merges up to there together. That is nearly always the
  newest merge, but GitHub does not promise the order.
- **A merge whose run was replaced has no result of its own**, and no automatic images. GitHub shows its run as cancelled.
  So a check that compares `develop` with an earlier commit must take the last commit that was really checked, not the
  push before.
- The job `what to run` in `crime-or-die.yml` asks git what a pull request changes. It has no path filter, because
  GitHub only looks at the first 300 files for that.
- Its rule lists what does **not** count. A new package counts by itself, and so does `package-lock.json`.
  `scripts/ci-paths.test.mjs` fails when Crime or Die starts to use a package on that list: take it off.
- When it cannot tell what changed, everything runs.

## Crime or Die

Its tests build whole cities and play in them. That is most of the test time of this repository: 36 minutes of work on
five machines until December 2026, and about 15 since what is below.

| What                                     | Where                                 | Why                                                                             |
| ---------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------- |
| What follows from the city is made once  | `works.ts`, `rounds.ts`, `nearby.ts`  | Every test made it again for each player and for the town. That was most of it. |
| Files share a process (`isolate: false`) | `games/crime-or-die/vitest.config.ts` | The game is loaded and warm after the first file                                |
| More room for short-lived memory         | `execArgv` there                      | About a third of the time went to cleaning up                                   |
| Node 24                                  | `crime-or-die.yml`                    | Faster. This game only runs in a browser, never on Node.                        |
| Parts that all take as long              | `cli/split.ts` and `test-times.json`  | By number of files, some took 10 minutes and others 6                           |

- A fourth process on the same machine does not help: it has 2 real cores.
- **GitHub gives quick machines and slow ones.** On a slow one all files take longer alike, up to 1.7 times as long as on a
  quick one, and nearly every run has one. So the slowest machine is what you wait for, however even the parts are.
- **Measured at the end of December 2026:** with three machines the slowest took 7:50 to 13:42, in ten runs. With four it took
  7:47 to 7:50, in three runs.
- **How many there are, only the list `part` in `crime-or-die.yml` says.** The rest reads it there.

### The lock: a pull request against its base

The job `the same as its base` in `crime-or-die.yml` plays [the scenes](../games/crime-or-die/src/scenes/README.md) on the
pull request and on its base, and compares every second. `scripts/scenes-compare.mjs` does it, and its first lines say how
to run it yourself.

| Branch                      | When it runs                         | When something differs             |
| --------------------------- | ------------------------------------ | ---------------------------------- |
| With `refactor` in its name | Always, whatever files it changes    | Red, with the second and the field |
| Any other                   | Together with the tests of this game | A report. It never stops anything  |

- **"New" means: not compared.** The scene needs something that the door of the base does not have yet. It is not red, but
  there is a warning.
- **`THE LOCK ITSELF CHANGED`** is the first thing it says when a pull request changes the job, its script or the kit. Then green
  is not enough: those files need a review by hand.
- **The two sides play in opposite orders.** So a scene that changes because of one before it shows too. The log then says
  that it depends on other scenes, and not that the game changed.
- The films of a base are kept for the next push. Without them the job plays the base again.
- **Three minutes is the most it may take.** Measured with 34 made-up scenes of 11 seconds, for the whole job: 1:28 to 1:58,
  and 2:32 to 2:51 when it has to play the base too. When something differs it plays once more, and takes over a minute
  longer. Measure again when the real scenes are in.

### The pictures: what it looks like against its base

The lock does not draw. The job `the same pictures as its base` in `crime-or-die-pictures.yml` builds the site of the pull request
and of its base, takes 91 pictures of each and compares them pixel by pixel. What is in them, what is forgiven and what to do when it is
red: [the README of the pictures](../games/crime-or-die/src/scenes/pictures/README.md).

- On a branch with `refactor` in its name it runs for any file in `src` or `cli` of the game, and a difference is red. On any other
  branch it runs only for what draws, the screen and CSS, and a difference is a report.
- **Skipped is not the same.** When there are no pictures GitHub shows the job as skipped, and a line says that nothing that draws
  changed.
- **4 to 7 minutes,** depending on the machine, and about 2 more when something differs, because it looks twice. Nearly all of that is
  the processor: every picture more costs time.

### When you write a test there

- **A process is shared.** Put back what you change outside of your test: `vi.unstubAllGlobals()`,
  `vi.useRealTimers()`, `mockRestore()`.
- **`vi.mock` needs a process of its own.** Add the file to `ALONE` in `vitest.config.ts`.
- **All towns of one city share what is worked out.** To see whether another device gets the same, give it a copy of
  the city: `{ ...city }`.
- **One city for a file**, made at the top. Making one takes about a second and a half.

### When something in a town follows from the city alone

Work it out once for each city, in a `WeakMap<City, …>`, as many files there do. Never put in it what can change: what
is taken, hit or broken belongs to one town.

### When the parts are no longer even

```sh
node scripts/test-times.mjs                # the newest green runs, of develop and of pull requests
node scripts/test-times.mjs <run id> ...   # these runs
```

It writes `games/crime-or-die/test-times.json`: of every test file the middle of its times in those runs. Commit that. Old
times only make the parts uneven: every file still runs, a new one too. Without run ids it skips runs from before `SINCE` in
the script: move that when something made many tests slower or faster. Another number of machines is no reason: the time of a
file does not depend on it, so runs from before count too.

Every run looks at the list. Machine 1 warns for all of them, under **Annotations** in the summary of the run and in the
**Checks** tab of the pull request, not in its conversation, when:

- a test file is not in the list, so it counts as 3 seconds, or the list has a file that is gone;
- a file takes over 60 seconds;
- the parts are over a minute apart by the list.

It never stops a pull request. Do it again after many files moved or were cut, not for every new test.
