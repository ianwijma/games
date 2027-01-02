# Tests on CI

How the tests run on GitHub, why it is like this, and how to keep it fast.

**The goal:** a pull request has its answer within 10 minutes, on as few machines as possible.

## Machines are what runs out

The account gets **20 jobs at once, for all of its repositories together**. In December 2026 one push
took 8 of them for tests and up to 4 for the preview. On busy days about 30 jobs waited, and the queue took
as long as the tests. So another machine is not free speed: somebody else waits for it. First make the work
less.

| Workflow                    | Machines | On a pull request                                                                                                                       | After a merge, before a release |
| --------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `ci.yml`                    | 1        | Always: lint and checks. Types, tests and build: all, or with only games and documents changed, those games and what uses them          | Always                          |
| `crime-or-die.yml`          | 2 to 6   | One of half a minute or less always, to decide. The lock, and one to four with tests, when it changes something that game is built from | Four, called by `ci.yml`        |
| `crime-or-die-pictures.yml` | 2        | One of a few seconds always, to decide. The other one when it can change what that game looks like                                      | Never                           |
| `engines.yml`               | 3        | When it changes a Rust engine                                                                                                           | Always, called by `ci.yml`      |
| `long-evening.yml`          | 1        | Never: [it plays Crime or Die for too long](../games/crime-or-die/src/scenes/long.md)                                                   | After a merge, on its own       |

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

Its tests build whole cities and play in them. That is most of the test time of this repository.

**The refactor of January 2027 took them from 58 to 80 minutes of work,** added up over all machines. That is the tests' own time:

|                                                       | Before (`038914f0`) | After (`9d8b62a1`) |
| ----------------------------------------------------- | ------------------- | ------------------ |
| Test files                                            | 263                 | 631                |
| Tests that were there already                         | 58 minutes          | 58 minutes         |
| 350 files in which at least half of the tests are new | none                | 22 minutes         |

- **With loading each file it is 90 to 105 minutes after it.** That is what `Seconds per file` in a log and `test-times.json` count, so never compare
  those with the 80. What it was before nobody knows: those logs do not say it.
- **Cutting big files costs little:** about 22 pieces make a city more, by estimate 2% of all.
- **How sure that is:** the middle of five runs on each side. Two runs of the same code can be 30% apart, by the machines that they get.

What keeps it from being much more:

| What                                     | Where                                 | Why                                                                             |
| ---------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------- |
| What follows from the city is made once  | `works.ts`, `rounds.ts`, `nearby.ts`  | Every test made it again for each player and for the town. That was most of it. |
| Files share a process (`isolate: false`) | `games/crime-or-die/vitest.config.ts` | The game is loaded and warm after the first file                                |
| More room for short-lived memory         | `execArgv` there                      | About a third of the time went to cleaning up                                   |
| Node 24                                  | `crime-or-die.yml`                    | Faster. This game only runs in a browser, never on Node.                        |
| Parts that all take as long              | `cli/split.ts` and `test-times.json`  | By number of files, some took 10 minutes and others 6                           |

- A fourth process on the same machine does not help: it has 2 real cores.
- **GitHub gives quick machines and slow ones.** On a slow one all files take longer alike, often 1.7 times as long as on a
  quick one, and nearly every run has one. So the slowest machine is what you wait for, however even the parts are.
- **Measured at the end of December 2026:** with three machines the slowest took 7:50 to 13:42, in ten runs. With four it took
  7:47 to 7:50, in three runs.
- **How many there are, only the list `part` in `crime-or-die.yml` says.** The rest reads it there.

### Which tests a pull request runs

Those that can see what it changes. After a merge all of them run on `develop`. The job `what to run` decides it with
`scripts/tests-to-run.mjs`. To see it for your own branch, commit and run `node scripts/tests-to-run.mjs`.

| What changed                                                                                  | What runs                                                 |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| A file of the game                                                                            | Every test file that reaches it by imports, in any folder |
| Only its comments or types                                                                    | The few that look at its text. The job `check` does types |
| Pins, a style sheet, other data                                                               | The tests that use it                                     |
| A `.md`, `structure.json`, another game, the site                                             | Nothing                                                   |
| A package, the lockfile, `vitest.config.ts` and what it uses, the workflow, the script itself | All                                                       |
| Something it has no place for, or anything that goes wrong                                    | All                                                       |

- **What counts as an import** is what is still there when the game runs: also `import()`, a worker, `vi.mock`,
  `import.meta.glob` and `new URL("./pins.json", import.meta.url)`. An import of types only does not.
- **A file that finds others in another way is blind:** it uses `fs`, its own folder, or a path that is worked out. The tests
  that reach it always run, until a line in `LOOKS` in the script says what it reads. `npm run check` is red when a test is
  blind, so a new one gets its line.
- **What it says:** a line under **Annotations**, and in the summary of the run which changed file added how many tests, and what
  was skipped. With nothing to run the test job shows as skipped, and not as passed.
- **To run all of them:** give the pull request the label `all tests`. Then push, or choose "Re-run all jobs" of `Crime or Die`.
- **The machines follow from the work:** as few as have 200 seconds or less each by `test-times.json`. On a slow machine, that takes
  1.3 times as long, that is under 5 minutes.
- **Red on `develop` after a merge** can be a test that the pull request skipped. The job `what came in since the last green run`
  then names the pull requests.
- **Red with some of the tests and green with `all tests`?** Look first for a test that only passes because another file in the same
  process loaded something before it. With fewer files in a process that can show for the first time.
- **A pull request that changes the script or the workflow is judged by its own version of them.** That is fine for one owner. Of one
  from a fork, read the diff of those files first.
- **It is little for the rules.** Nearly every test of `room` and `play` reaches `play/town.ts`, and that uses the casino, the shops
  and the people. So one changed file there runs about 70% of the test time. A change of the screen, a scene or a test runs less than 10%.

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
- **It takes about 5 minutes:** 3:37 to 6:18, and 5:06 in the middle, for the whole job in 24 pull requests of 1 and 2 January 2027,
  with 55 scenes. It was meant to stay under three, but the tests beside it take longer, so nobody waits for it. When something
  differs it plays once more, and a scene that is new made it 9 minutes. So look at the time of a new scene before you add it.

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
- **A helper that more files share has no hooks.** It only runs once in a process, so a `beforeEach`, an `afterEach` or a `vi.setConfig`
  at its top counts for the first file that loads it and for no other, and nothing is red. Put those in each test file. What is made once
  for a file, such as a town, comes out of a function that each file calls: `crashTown` in `play/town/testcrash.ts`.
- **A file gets too big?** `scripts/refactor/cut-by-subject.mjs` cuts it by subject, and proves that no test changed. With `--played` Vitest
  itself counts the tests, before and after.
  - Cut where a reader gains by it, and not for the clock alone. A cut makes no machine faster: what counts is the sum of all files.
  - Run `npm run typecheck -w @games/crime-or-die` after it. A cut leaves names that nobody uses any more, and those are red.
  - Write the seconds of the pieces in `test-times.json` by hand. `test-times.mjs` has those of the whole file until the old runs are too old.
- **Some big files stay whole,** because a cut costs more than it is worth. Every piece makes its own city and town, and that is about 5 seconds
  on CI: `play/step`, `play/falling`, `play/world`, `play/town/rolling`, `play/patrolwheel`, `play/patrolsteps`, `features/army/rules`,
  `features/police/rules` and `sound/order`. Or all tests use one big table: `play/actions`, `play/weapons` and `room/hear`. Others are not
  small, but about one thing in its order: `room/run`, `room/pagemoves`, `maker/makerpage`, `features/docks/player`, `features/health/player`
  and `play/policelists`.
- **The biggest one that stays is `designer/input`,** with 1,500 lines. Its tests write on the variables of one stage of 220 lines, and nobody
  can write on an import. Its last test also needs every story in one file. `room/board` and `designer/casino` have such a stage too.
- **These can take over a minute on CI, and stay.** A file over 60 in `test-times.json` is cut, or it has its line here with why. Else
  `npm run check` is red: `scripts/slow-tests.test.mjs`.
  - `draw/frames`: nearly all of it is pictures, and nearly every test there uses the same ones.
  - `map/highsliders` and `play/beaches-presets`: each is one test, so a cut would change it.
  - `map/presets`: its slow test is one test with three rows. In two files that whole test would be there twice, and no machine gets faster.
  - `designer/input`: for the reason above, and only on a slow machine.
- **How much work something does can be counted,** in steps and not in seconds, so it is the same on every machine. `map/work.test.ts` does that
  for the map maker. Red there means that a change makes it work harder: the top of that file says what to do, also when Node goes up.
- **`vi.mock` needs a process of its own.** Add the file to `ALONE` in `vitest.config.ts`.
- **All towns of one city share what is worked out.** To see whether another device gets the same, give it a copy of
  the city: `structuredClone(city)`, as a page gets one from its worker. It takes a few milliseconds. With `{ ...city }` only what hangs on the
  city itself is new: a `Station`, an `Island` or a `Transit` in it is still the same one, and things hang on those too.
- **One city for a file**, made at the top. Making one takes about a second and a half.
- **On the whole runtime too:** `room/testtable.ts` keeps the map of the last table, and with the same settings the next one gets a copy of it.
  The game made it again for each test before that, a second each time here and two on CI. So ask for other settings only when your test is about
  them. **Only the map is kept, and not what hangs on it,** such as who works in the yards that somebody came by: with one
  city for two tables the second one saw four times as many people there. A save always gets a map that is made for it.
- **Every test has a minute,** and so has what runs before and after it, by `testTimeout` and `hookTimeout` in `vitest.config.ts`. It
  was the 5 seconds of Vitest. The first test that makes a street takes 3 to 5 seconds, and more than 10 on a busy machine: such a test
  was red without a mistake. A file that needs more says so itself, with `vi.setConfig`.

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

Those warnings never stop a pull request. **A new list can:** run `npm run check` after you wrote one. It is red when a file over 60 seconds
has no reason [above](#when-you-write-a-test-there).

Do it again after many files moved or were cut, not for every new test.
