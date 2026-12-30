# Tests on CI

How the tests run on GitHub, why it is like this, and how to keep it fast.

**The goal:** a pull request has its answer within 10 minutes, on as few machines as possible.

## Machines are what runs out

The account gets **20 jobs at once, for all of its repositories together**. In December 2026 one push
took 8 of them for tests and up to 4 for the preview. On busy days about 30 jobs waited, and the queue took
as long as the tests. So another machine is not free speed: somebody else waits for it. First make the work
less.

| Workflow           | Machines | On a pull request                                                                                                              | After a merge, before a release |
| ------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| `ci.yml`           | 1        | Always: lint and checks. Types, tests and build: all, or with only games and documents changed, those games and what uses them | Always                          |
| `crime-or-die.yml` | 3        | When it changes something that game is built from                                                                              | Always, called by `ci.yml`      |
| `engines.yml`      | 3        | When it changes a Rust engine                                                                                                  | Always, called by `ci.yml`      |

- `Images` and releases wait for `CI`, so for all of it.
- The path filter in `crime-or-die.yml` lists what does **not** count. A new package counts by itself.
  `scripts/ci-paths.test.mjs` fails when Crime or Die starts to use a package on that list: take it off.
- `package-lock.json` alone does not start those tests on a pull request. After the merge they run.
- GitHub only looks at the first 300 files of a pull request for a path filter. A bigger one can miss them, and
  then they run after the merge.

## Crime or Die

Its tests build whole cities and play in them. That is most of the test time of this repository: 36 minutes of work on
five machines until December 2026, and about 15 since what is below.

| What                                     | Where                                 | Why                                                                             |
| ---------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------- |
| What follows from the city is made once  | `works.ts`, `rounds.ts`, `nearby.ts`  | Every test made it again for each player and for the town. That was most of it. |
| Files share a process (`isolate: false`) | `games/crime-or-die/vitest.config.ts` | The game is loaded and warm after the first file                                |
| More room for short-lived memory         | `execArgv` there                      | About a third of the time went to cleaning up                                   |
| Node 24                                  | `crime-or-die.yml`                    | Faster. This game only runs in a browser, never on Node.                        |
| Three parts that take as long            | `cli/split.ts` and `test-times.json`  | By number of files, some took 10 minutes and others 6                           |

- A fourth process on the same machine does not help: it has 2 real cores.
- **The same tests can take 25% longer from one run to the next**, all files alike. So leave room: on two machines they
  took 8 minutes in one run and 10 in another, on three a bit over 5.

### When you write a test there

- **A process is shared.** Put back what you change outside of your test: `vi.unstubAllGlobals()`,
  `vi.useRealTimers()`, `mockRestore()`.
- **`vi.mock` needs a process of its own.** Add the file to `ALONE` in `vitest.config.ts`.
- **All towns of one city share what is worked out.** To see whether another device gets the same, give it a copy of
  the city: `{ ...city }`.
- **Take a city from `cityOf` in `src/testcities.ts`**, never from `makeCity`: test files share it. Never write in it. A
  test that writes in a city, builds one twice to compare, or looks at work that is done bit by bit makes its own.
- **A shared city is warm: it is not what a fresh session starts with.** Its yards are worked out already, dump trucks and
  all, and other files may have begun with its boats, tractors and stations. A test about the first time that somebody
  comes near something makes its own city.

### When something in a town follows from the city alone

Work it out once for each city, in a `WeakMap<City, …>`, as many files there do. Never put in it what can change: what
is taken, hit or broken belongs to one town.

### When the parts are no longer even

```sh
node scripts/test-times.mjs          # the newest green run of develop
node scripts/test-times.mjs <run id>
```

It prints the times. Put them in `games/crime-or-die/test-times.json`. Old times only make the parts uneven: every file
still runs, a new one too.
