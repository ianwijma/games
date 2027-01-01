# The refactor, step by step

This is the plan of the refactor of Crime or Die. The decisions are in [`decisions.md`](decisions.md) and the open questions in [`open-questions.md`](open-questions.md). The live status of each part is on the owner's page `whltiu8n`, not in this file. The owner gave the go on 2026-12-31.

130 parts in ten stages. Each part says what it builds, which files it owns, what it waits for and what it unblocks.

## Where we go

- **Work side by side:** 46% → under 5% of PRs edit four or more of the six hub files.
- **Similar features:** 10 to 17 → 3 shared files a new casino game edits. After: one line in three lists.
- **Big files:** 29 → 0 files over 1,000 lines. No limit is set: standards come after, your choice.
- **Import circles:** 48 → 0 files in a circle of values. Circles of types only go away outside the core.
- **CI:** 9 to 11 min → under 7.5. Measured after stage 1: 10 min 22 in the middle. So a fourth test machine comes (decision 35), and then a PR runs only the tests that import what it changed (decisions 36 and 38).

Sizes, circles and CI times are measured on the day of go, 31 December, on develop `038914f0`: 635 source files with 191,935 lines, 263 test files with 2,672 tests, 5 circles of values, and eight CI runs. The two numbers about PRs are from 117 merged PRs, up to `51cea139`. The target for CI is an estimate.

### What came of it

Measured on 2 January 2027, on develop `01ce94f4`, in the same way as on the day of go (part C7).

| Goal                                                             | Before          | Aim       | Now                                                              |
| ---------------------------------------------------------------- | --------------- | --------- | ---------------------------------------------------------------- |
| Files of the game of 1,000 lines or more                         | 29              | 0         | 0. The biggest is `play/world.ts`, with 993                      |
| Files in a circle of values                                      | 48              | 0         | 0                                                                |
| Shared files that a new casino game edits                        | 10 to 17        | 3         | 5, one line in each. The compiler names the ones that you forget |
| The checks of a pull request that changes the game and documents | 9 to 11 minutes | under 7.5 | 6.6 in the middle of 22, and 18 of them under 7.5                |
| Pull requests that edit four or more hub files                   | 46%             | under 5%  | To be counted on the first 20 features after this                |

- **The same game in more files:** 627 became 1,412, with 167,681 lines of code where it was 161,043 (+4%). Comments went from 19,977 to 23,502 lines, and imports from 4,027 to 8,314. 32 features have a folder of their own.
- **What counts as a file of the game:** every `ts` and `tsx` in `src`, without the tests, their helpers and the scenes of the lock. Of the helpers one is bigger: `draw/testworlds.ts`, with 1,090 lines.
- **The price is in the tests:** 263 test files became 632. All of them together were 58 minutes of work on CI and are 80 now. The ones from before take as long as they did.
- **A pull request that changes `scripts/` too** takes 10.3 minutes in the middle, of 51: then the tests of all games run.

**The speed of the game,** in milliseconds. The long evening on the version of 30 December (`f457ae17a`) and on `a64c6ecb`, in turns, 12 rounds on one machine. Of every step the quickest counts. The old version was in it twice, and differs at most 0.8% from itself. The limit is 5%.

| What                          | Before | Now   | Middle | Mean  |
| ----------------------------- | ------ | ----- | ------ | ----- |
| The host, one step            | 0.943  | 0.946 | +0.4%  | +1.3% |
| The host makes a message      | 0.084  | 0.083 | -0.2%  | -0.3% |
| The page of a guest, one step | 0.238  | 0.240 | +1.0%  | +1.7% |
| A guest takes a message in    | 0.149  | 0.154 | +3.3%  | +3.0% |

Drawing was only measured against the stored numbers of `cli/speed.json`, and not in turns: +2.6%. The machine can be a part of that. On the same day and machine the step of the host was 4.1% over its stored number, and in turns it is 0.4%.

### A new feature, after

```
features/races/
  types.ts        the contract, written first
  rules.ts        agent 1
  wire.ts host.ts page.ts   agent 2
  draw.ts sound.ts          agent 3
  hud.tsx hud.css           agent 4

its behaviour test, in the folder of the lock:
scenes/water/race.ts

plus one line in each list it needs:
play/systems.ts   room/parts.ts
draw/drawers.ts   the HUD list
```

### What stays the same

- **The game.** No rule, no byte on the network and no pixel is meant to change.
- **The folders.** `play`, `room`, `draw`, `map` and the rest stay. `features/` comes next to them.
- **The speed of the game.** Measured before and after.
- **Four test machines**, since part C6 (it was three). The lock and the pictures each add one job.

## The road

- **About 18 working days** with 8 agents on two machines (15 to 22). An estimate. Agents work day and night, so on the calendar it can be less.
- **No features from your go until the lead says it is done.** You start them again yourself. That is your choice.
- **No fixes while the hubs are cut,** about 4 days.
- **You play twice:** about day 10, and at the end. Nothing waits for you.
- **Sizes:** S is about two hours, M half a day, L a day. For one agent, with CI and review.

The stages on a line of 20 working days:

| Stage                       | Agents                               | Days     |
| --------------------------- | ------------------------------------ | -------- |
| 1 · The safety net          | 8 agents                             | 1 to 4   |
| 2 · Untangle                | 4 agents, then one codemod at a time | 3 to 5   |
| 3 · Contracts and the pilot | 6 agents                             | 5 to 7   |
| 4 · Cut the hubs            | 8 agents                             | 7 to 10  |
| 5 · Families                | whoever is free, then 4 agents       | 8 to 12  |
| 6 · Feature folders         | 8 agents, 34 features                | 11 to 16 |
| 7 · The quiet giants        | whoever is free                      | 8 to 17  |
| 8 · The close               | 2 agents                             | 17 to 18 |
| 9 · Later                   | its own go                           | 19 to 20 |

No fixes on days 7 to 10. You play a preview on about day 10 and day 18. The work goes on while you do.

### Which stage waits for which

| Stage                     | Waits for                                  |
| ------------------------- | ------------------------------------------ |
| 0 Your word               | the release, and the other threads settled |
| 1 The safety net          | 0                                          |
| 2 Untangle                | 1                                          |
| 3 Contracts and the pilot | 2                                          |
| 4 Cut the hubs            | 3                                          |
| 5 Families                | the codemods of 2                          |
| 6 Feature folders         | 4, 5 and the pilot                         |
| 7 The quiet giants        | the codemods of 2                          |
| 8 The close               | 6 and 7                                    |
| 9 Later                   | 8, and its own go                          |

## The parts

More can start than there are agents: the lead picks what unblocks most.

### Stage 0 · Your word

Nothing starts before it. The release goes out first, and the other threads are settled.

| Part | Name                      | Size | Who  | Level | Waits for |
| ---- | ------------------------- | ---- | ---- | ----- | --------- |
| A1   | Go                        | S    | you  | —     | —         |
| A2   | The plan in the repo      | S    | lead | —     | A1        |
| A3   | Look again at what landed | S    | lead | —     | A1        |

#### A1 · Go

_Needs you._

- Say go. That opens the window: no features from here, until the lead says the refactor is done.
- Before it: the release is out, the other threads are settled, and this PC has more than read-only access to `ubuntu-devbox`.
- You name the threads we use to talk.

Owns: Nothing.

Done when: You said go.

#### A2 · The plan in the repo

- This plan as `docs/crime-or-die/refactor/plan.md`, next to the decisions and the questions of the refactor.
- The live status stays on this page. Only the lead changes `status.json`.

Owns: `docs/crime-or-die/refactor/`

Done when: A PR with only docs is merged.

#### A3 · Look again at what landed

- The plan was measured on develop `51cea139`. Seven PRs for this game landed since, and a release comes first.
- At go the lead measures again: sizes, circles and CI times.
- Line numbers in this plan are from 30 December. Each cut looks its sections up again.

Owns: This page

Done when: The numbers at the top of this page are from the day of go.

### Stage 1 · The safety net

A lock on behaviour, a guard on structure, a faster CI. Almost all new files.

| Part | Name                              | Size | Who       | Level      | Waits for                                                      |
| ---- | --------------------------------- | ---- | --------- | ---------- | -------------------------------------------------------------- |
| L1   | The scene kit                     | M    | architect | extra high | A1                                                             |
| L0   | What a game-second costs          | S    | coder     | medium     | L1                                                             |
| L2   | PR against develop, in CI         | M    | shipper   | extra high | L1                                                             |
| L3a  | Scenes: on the road               | L    | coder     | high       | L0                                                             |
| L3b  | Scenes: on the water              | L    | coder     | high       | L0                                                             |
| L3c  | Scenes: crime and police          | L    | coder     | high       | L0                                                             |
| L3d  | Scenes: indoors and money         | L    | coder     | high       | L0                                                             |
| L4   | The long evening, and bots        | M    | coder     | high       | L0                                                             |
| L5   | Pins for what travels             | M    | coder     | high       | A1                                                             |
| L6   | Pins for the screen               | M    | designer  | high       | L1                                                             |
| L7   | Pictures, PR against develop      | M    | designer  | high       | L2                                                             |
| L8   | The speed, measured               | S    | coder     | medium     | L4                                                             |
| G1   | The guard                         | M    | coder     | high       | A1                                                             |
| G2   | The page for agents               | S    | lead      | —          | A1                                                             |
| C2   | The two slowest test files, cut   | M    | coder     | medium     | A1                                                             |
| C3   | Cities shared between test files  | M    | coder     | high       | C2                                                             |
| C1   | Even parts                        | S    | shipper   | medium     | C2, C3                                                         |
| C4a  | The shared check job              | M    | shipper   | high       | A1                                                             |
| C4b  | Runs on develop are not cancelled | S    | shipper   | medium     | L2                                                             |
| C5   | Measure: ten runs                 | S    | lead      | —          | C1, C4a, C4b, L2, L3a, L3b, L3c, L3d, L4, L7                   |
| C6   | A fourth test machine             | S    | shipper   | medium     | C5                                                             |
| C8   | Only the tests a PR touches       | M    | shipper   | high       | C6                                                             |
| L9   | The lock is complete              | S    | lead      | —          | A2, A3, G1, G2, L2, L3a, L3b, L3c, L3d, L4, L5, L6, L7, L8, C5 |

#### L1 · The scene kit

- `src/scenes/door.ts` is the only file that imports the game. So scenes survive every move.
- The scenes of a PR are played on the PR and on its base, each through its own door. So a new scene also runs on the base.
- A fingerprint for each game-second: the save, cars, traffic, walkers, events, each player, the action labels, and what each page hears.
- The report names the first second and the first field that differ.
- A self-check: a scene played twice, in another order, gives the same.

Owns: `src/scenes/` (new): the door, the kit and four empty lists

Done when: One example scene gives the same fingerprint twice, on CI.

#### L0 · What a game-second costs

- Measured on CI: one game-second with and without traffic, with one page and with three.
- Tests of today play 2 to 28 game-seconds per second. The lock's budget of 3 minutes depends on it.
- It sets how long a scene may be. 5 to 15 game-seconds is the start.

Owns: A note in `src/scenes/`

Done when: Four numbers, and the length of a scene that follows from them.

#### L2 · PR against develop, in CI

- One job plays the scenes on the PR. The fingerprints of its base are kept per commit, set of scenes and version of Node.
- When they are missing, the job makes them itself. The base gets its own install.
- It runs on every refactor PR, whatever files it changes. GitHub looks at only 300 files of a PR to decide.
- A refactor branch: any difference is red. A PR that changes a rule on purpose is tried once: it must turn red.
- Budget: 3 minutes.

Owns: `.github/workflows/crime-or-die.yml`, `scripts/scenes-compare.mjs`

Done when: A PR with a move is green. A PR that changes a rule shows which second differs. Two old gaps in this workflow are closed, found in the review of C4a: a PR that changes only the lock file skips the game's tests, and so does a very large PR whose only matching file is past GitHub's limit for path filters.

#### L3a · Scenes: on the road

- Eight features: stealing, driving and crashing; garage and tuning; buyers and wanted cars; trams, metro and stations; the railway; driving into buildings; snow; cash bags.
- Each scene starts at the spot and plays 5 to 15 game-seconds.

Owns: `src/scenes/road/` (new)

Done when: Every feature in the list has a scene that is the same twice.

#### L3b · Scenes: on the water

- Seven features: the ferry; boats; boat races; docks and cranes; container ships; oil; beaches and rafts.

Owns: `src/scenes/water/` (new)

Done when: Every feature in the list has a scene that is the same twice.

#### L3c · Scenes: crime and police

- Nine features: police; helicopters; army and tanks; weapons; glass and wreckage; fire; ragdolls; hiding in bins; the prison.

Owns: `src/scenes/law/` (new)

Done when: Every feature in the list has a scene that is the same twice.

#### L3d · Scenes: indoors and money

- Ten features: people in shops; hold-ups and banks; burglary; warehouses; jobs; health, hospital and lives; safehouses; casino; arcade; the day, quota and saves.

Owns: `src/scenes/indoors/` (new)

Done when: Every feature in the list has a scene that is the same twice.

#### L4 · The long evening, and bots

- One scene with 3 players and 5 game-minutes, with everything on.
- Bots with a seed press whatever `actionsOf` offers: 8 seeds of 60 seconds.
- Rules that always hold: nobody in a wall, no broken numbers, money never below zero, save then load gives the same.
- Too long for every PR. It runs after each merge, against the commit before, and before each preview.

Owns: `src/scenes/evening.ts`, `bots.ts`, `always.ts` (new)

Done when: The same twice. A refactor merge that changes it is undone.

#### L5 · Pins for what travels

- Stored messages: the bytes must stay the bytes. No test pins them today.
- Also a message that is full, the flag that rafts and oil share, numbers given at first mention, and the same snapshot twice.
- An old save that must still load. Made by an agent, never from a player.
- The order of every list that travels as a number: cars, weapons, shop kinds, jobs, spots and more.

Owns: New test files in `src/room/` and `src/map/`, with their stored files

Done when: Changing an order or a byte turns a test red.

#### L6 · Pins for the screen

- The list of boxes that is drawn, for six fixed worlds. No pictures.
- The calls to the graphics card for fixed worlds, through a fake one: which program, which blend, in which order.
- The text of the HUD for fixed states.
- A script that proves CSS slices joined are the old file.

Owns: New tests in `src/draw/` and `src/designer/`, `scripts/css-same.mjs`

Done when: Swapping two drawers turns a test red.

#### L7 · Pictures, PR against develop

- A fixed set of scenes, drawn on the PR and on its base, in one job. Same scene, same moment. Nothing is stored.
- From the real build: the game and the map maker's page, on desktop and on a phone.
- Only for PRs that touch drawing, the HUD or CSS.
- It catches what a list of boxes cannot: shaders, layout, the order of CSS.

Owns: A workflow file of its own, `src/scenes/pictures/` (new)

Done when: A PR that swaps two CSS rules is red.

#### L8 · The speed, measured

- How long one step of the long evening takes, and how long one frame takes, on the PC with its real graphics card.
- Measured now, when the hubs are cut, and at the end.

Owns: A small script in `games/crime-or-die/cli/`

Done when: Two numbers now. Later ones are within 5%.

#### G1 · The guard

- Which folder may import which.
- No new circle of values: red. Circles of types only are counted, not red: every cut adds files around `Town`.
- Nothing adds itself to a list when a file loads.
- The biggest files are listed. Nothing is red for size: you want no limit.
- Under 10 seconds, inside `npm run check`.

Owns: `scripts/check-structure.mjs`, its test, `games/crime-or-die/structure.json`, one line in the root `package.json`

Done when: Green on develop as it is. Red on a new circle of values.

#### G2 · The page for agents

- `games/crime-or-die/AGENTS.md`, about 120 lines: the folders, the directions, the test helpers, the words.
- `docs/crime-or-die/structure.md`: the shape we go to.
- It is updated at the end of each stage.

Owns: Those two files

Done when: A new agent finds the right folder without reading a hub file.

#### C2 · The two slowest test files, cut

- `map.test.ts` is one file of 434 seconds. It builds about 334 cities. It becomes seven files of about 50 seconds.
- `runtime.test.ts` takes 193 seconds. It becomes three files.
- A city with the same settings is built once per file.

Owns: `src/map/map.test.ts`, `src/room/runtime.test.ts` and the files they become

Done when: No test file takes over 90 seconds. The same tests pass.

#### C3 · Cities shared between test files

- Tried on 31 December, and it does not pay: sharing cities between test files went in as PR 265 and came out again as PR 284. On CI the tests took 16 to 17% longer, and the map tests twice as long.
- Why: freezing a shared city makes the helpers that tests and the map maker share slower for the rest of a process, and about 1 GB of cities stays in memory. Without freezing nothing stops one test from writing in the city of the next.
- A version without freezing gave 11% in total, but hardly anything on the slowest process, so a PR waits no shorter.
- What is left: six files reuse a city within the file itself (`runtime`, `quota`, `workday`, `tools`, `beaches`, `presets`). Nothing is shared between files.
- A gain for CI is measured the way CI runs: nine processes of about 30 files, old and new at the same moment.

Owns: The first lines of those six test files

Done when: Those six files build fewer cities, measured on CI-like processes, and every test still passes.

#### C1 · Even parts

- New times in `test-times.json`. It is from before the speed-up, and 26 slow files are missing.
- A warning when a file takes over 60 seconds, or when the three parts are uneven.
- A file that is not in the list counts as 3 seconds. So this is done again after the codemods, when the hubs are cut, and after the folders.

Owns: `test-times.json`, `scripts/test-times.mjs`, `vitest.config.ts`

Done when: The three machines end within a minute of each other.

#### C4a · The shared check job

- On a PR it checks only what that PR can change. A PR for this game skips the tests of the 19 other games.
- After a merge everything still runs.
- It touches all games. You said yes.

Owns: `.github/workflows/ci.yml` (the check job), `turbo.json`

Done when: On a PR for this game alone the check job takes about 2.5 minutes (estimate).

#### C4b · Runs on develop are not cancelled

- 17 of the last 30 runs on develop were cancelled by the next merge. Three workflow files do that.
- The newest waiting merge always runs to the end.

Owns: Who cancels whom, in `ci.yml`, `crime-or-die.yml` and `engines.yml`

Done when: A merge on develop gets its full run.

#### C5 · Measure: ten runs

- Ten runs after stage 1, with the lock and the pictures in. Cold and warm.
- The goal: the middle run under 6 minutes, the slowest under 7.5.
- Over it: first less work. A fourth machine only if the slowest stays over 7.5. Your word.
- Also judged here: the lock takes 3 to 5 minutes where 3 was planned, and the pictures 4.5 to 7. A refactor PR holds 7 machines for most of its run, and the account runs 20 jobs at once, so three pushes at the same moment fill it. A fourth test machine makes that 8.
- After each merge one more machine plays the long evening, for 3 to 7 minutes.
- What part C3 found, measured as CI runs it: sharing cities between tests does not pay (PR 265 in and out, PR 304 not taken; the numbers are in PR 304). The time is in making cities (896 of 2401 s on one PC, and 350 of 412 maps are made only once), in what the game works out from a city, and in opening a test room (0.6 s each). Left to choose from: move one beach test to `presets` (39 to 7 s, about 1%, measured); smaller maps where a test only needs a street (changes what is tested, so a decision); make the game's own set-up faster (out of the refactor by decision 23).
- What part L0 found: the lock has two speeds, by the machine GitHub gives, about 2:49 or about 4:09. Films of `develop` kept by a job after each merge would save about 1:50 on a slow machine; worked out, not tried (`src/scenes/cost.md`).

Owns: Nothing.

Done when: The CI table on this page has measured numbers.

#### C6 · A fourth test machine

- Measured in C5, ten runs: a PR waits 8:23 to 14:20, in the middle 10:22. The slowest of the three test machines was a slow one of GitHub in 9 of 10 runs: about 9:55 for a third of the tests, against about 6 on a quick one.
- The tests run on four machines. The number stands in one place.
- Worked out: the slowest takes about 7:30 usually. A PR then holds 8 machines of the 20 the account runs at once.

Owns: the test matrix in `.github/workflows/crime-or-die.yml`, `cli/split.ts`, `scripts/test-times.mjs`, the lines about three machines in `docs/testing.md`

Done when: three real runs with four machines stand next to the ten with three, and every test file ran on exactly one machine.

#### C8 · Only the tests a PR touches

- A PR runs the tests that import what it changed, directly or through other files (decision 38). All tests run on `develop` after a merge. This changes decision 17, by decision 36.
- Measured on 45 merged PRs before building: documents, tests, scenes and the screen run 0 to 3% of the test time; a PR that changes the rules runs 71 to 88%, because nearly every test of `room` and `play` reaches `play/town.ts`. So it is drastic for 18 of 45 and small for a rules PR.
- Cutting `town.ts` does not make it less by itself: the same 15 rules PRs ran 77.2% before part U1 and 76.8% after. Those tests play in a real town, so they need it whatever file it is in. What would cut deeper is tests that need less of the town, and that changes what is tested: a decision, not a refactor.
- Real runs: a rules PR (170 of 288 files, four machines) ended in about 6:30; one drawing file (22 files, one machine) in 4:21 and a document in 4:55, where the lock is what a PR waits for.
- The lock and the pictures stay on every refactor PR: they are what guards a move.
- It has to say what it skipped, and never skip by mistake: when it cannot tell, it runs all.

Owns: how the test jobs choose their files, and a note in `docs/testing.md`

Done when: a PR that touches one folder is shown to run its tests and those that depend on it, with the time next to the runs of C6. A PR that touches a shared file runs all.

#### L9 · The lock is complete

- Every feature has a scene. The lock runs on every PR. CI is measured.
- From here code may move.
- To judge here, what the lock is known not to see. No scene has a garage on the right (part U6). No scene makes a city through the seed of a Random world; a test pins those seeds (part U5). The drawing half of trains and trams is seen by one test and by the pictures only (part U4). The long evening never reaches days with a quota, nights, the safehouse, the garage, tellers, a job that ends or pays, a race that finishes, a lost connection or a guest who reloads (part L4); the short scenes cover part of that. For each: a scene, a test, or a written "not guarded" in the part that will move it.
- Judged on 2026-12-31, on 37 short scenes and 9 long ones. The lock is complete for moves of imports and of whole files (the three codemods of stage 2), which the proof of part U0 and the types guard as well. It is not complete for the code below: the part that moves or cuts it first adds a scene or a test, in a PR of its own before the move.

  | Not played by any short scene                        | What does see it                                                                                                          | Who adds a short scene first      |
  | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
  | A day that ends without the quota: the round stops   | `room/run.test.ts`, `room/quota.test.ts`                                                                                  | the part that cuts the day's end  |
  | Buying a respray in the garage                       | The respray itself: `play/police.test.ts`, `room/reports.test.ts`, `room/packets.test.ts`. The buy in the garage: nothing | the part that moves the garage    |
  | A guest who loses the connection and comes back      | `room/along.test.ts` (one who rides along), `room/room.test.ts` ("when a connection breaks")                              | K2, before the network cuts       |
  | The owner of the room is away                        | `room/runtime.test.ts`: the city waits and nobody takes over                                                              | K2, before the network cuts       |
  | A guest who reloads the page in a round              | nothing: only the owner's reload                                                                                          | K2, before the network cuts       |
  | A garage on the right-hand side                      | `play/den.test.ts`, `draw/den.test.ts`                                                                                    | K1 and K3 keep the call (part U6) |
  | A Random world: the city from `seedOf`               | `room/workday.test.ts`, the seeds pinned                                                                                  | nobody, the pin is enough         |
  | Trains and trams drawn                               | one test in `room/room.test.ts`, and the pictures                                                                         | the part that cuts their drawing  |
  | The police know a car, and forget it after a respray | `play/police.test.ts`                                                                                                     | X13                               |
  | A phone app opened                                   | `designer/hud.test.tsx`, `room/lives.test.ts`, `play/afloat.test.ts`                                                      | the part that moves the phone     |
  | Rain and fog (snow has a short scene)                | The long scenes `bots/3-metro`, `bots/5-chop` and `bots/2-boats`; `sky/sky.test.ts`                                       | K3, with the weather helpers      |

Owns: Nothing.

Done when: Every part it waits for is done.

### Stage 2 · Untangle

Small moves and three codemods that break the import circles. Each part takes its own lines out of the guard's list in `structure.json`.

| Part | Name                                            | Size | Who      | Level      | Waits for           |
| ---- | ----------------------------------------------- | ---- | -------- | ---------- | ------------------- |
| U2   | The map circle                                  | S    | coder    | medium     | G1                  |
| U3   | The traffic and shops circles                   | S    | coder    | medium     | G1, L2, L4, L5      |
| U4   | Rules out of the drawing folder                 | M    | coder    | medium     | G1, L2, L4          |
| U5   | Small imports the wrong way                     | S    | coder    | medium     | G1, L2, L4, U3      |
| U6   | Nothing happens on import                       | S    | coder    | medium     | L2, L4              |
| U10  | The constants of jobs and patrols               | S    | coder    | medium     | G1, L2, L4          |
| U0   | The three codemods, written and tried           | L    | coder    | extra high | G1, U2, U3, U5, U10 |
| U7   | Codemod 1: weapons, health and people move down | S    | coder    | medium     | L9, U0, U4, U6      |
| U8   | Codemod 2: imports from the file itself         | S    | coder    | medium     | U7                  |
| U1   | Codemod 3: values and types out of town.ts      | S    | coder    | medium     | U8                  |
| U9   | Types to small files, by folder                 | M    | 4 coders | high       | U1                  |

#### U2 · The map circle

- Ten files import each other's values. `islands.ts` is in the middle.
- `map/plan.ts` gets the plan types, `radiusAt`, `cityRadiusAt` and `edgeOf`. `map/shape.ts` gets `islandName` and `shape`.
- The files that use them import from the new place. A re-export alone keeps the circle.

Owns: `map/islands.ts`, `map/mainroads.ts`, the two new files, and the import lines of the eight files that use them

Done when: No circle of values in `map/`. The city codes are the same.

#### U3 · The traffic and shops circles

- `traffic/areas.ts` gets `within`, `wider` and `together`. `people.ts` and `freight.ts` import them from there.
- `shops/kind.ts` gets the types and `THING_SIZE`.
- `shops/layout.ts` and `shops/samples.ts` import each other's values since the free samples landed, after this plan was measured. That circle goes too.

Owns: `traffic/flow.ts` lines 50 to 72, the top of `shops/kinds.ts`, `shops/layout.ts` and `shops/samples.ts`, the new files, and the import lines of their users

Done when: No circle of values in `traffic/` or `shops/`.

#### U4 · Rules out of the drawing folder

- The host takes `diceOf`, `parkedIn` and `Rides` from `draw/`. They move down to `map/`, `drive/` and `traffic/`.
- `diceOf` exists twice with the same sum. One stays.

Owns: `draw/meshes.ts`, `draw/props.ts`, `draw/rides.ts` and what moves with them

Done when: `room/city.ts` imports nothing from `draw/`.

#### U5 · Small imports the wrong way

- `RESPRAY`, `GUN`, `shopId`, `squares.ts` and `garages.ts` move to where shops can reach them.
- `shelf` and `surprise` leave `designer/`: the host uses them.
- The type `DayNow` leaves `top.tsx`.

Owns: Those files and their importers

Done when: The guard's list of wrong-way imports is 8 shorter: 6 from shops and 2 from the host, as the guard counts them. U4 takes out 3 more and U7 takes out 6. One that the guard found stays on the list: `designer/worker.ts` takes `keepCity` from `room/levels.ts` (part Q6).

#### U6 · Nothing happens on import

- `shops/den.ts` gets `onRight` from another file when that file loads. Moving files can change that order.
- It becomes a plain call, made where the game is put together.
- The guard against asking the same city twice stays.

Owns: `shops/den.ts`, `play/chops.ts`

Done when: No file changes another file by being loaded.

#### U10 · The constants of jobs and patrols

- `TICK`, `NO_SIGHT` and `TWO_STARS` leave `jobs.ts`. `TICK` leaves `patrol.ts`.
- Without this, 13 files in `play/` stay in a circle after codemod 3.

Owns: The top of `play/jobs.ts` and of `play/patrol.ts`, and two new small files

Done when: The only circle of values left in `play/` runs through `town.ts`.

#### U0 · The three codemods, written and tried

- The codemods of U7, U8 and U1 are written and tried first. A codemod reads the code as a tree, with TypeScript itself. No search and replace on text.
- Each codemod goes into its PR.
- There are five to copy from in `scripts/refactor/` (parts U2, U3, U4, U5 and U10), each with a `--verify` that compares every statement, what every name means and the order of loading. The one of U3 works on all of `src/` and `cli/`, tests too. `jobconsts.ts` takes the type `JobSight` from `jobs.ts`.

Owns: `scripts/refactor/` (new)

Done when: A draft PR with the result of all three is green. It is not merged.

#### U7 · Codemod 1: weapons, health and people move down

- `arms.ts` and `health.ts` to `people/`: 71 and 41 importers, counted again.
- `folk.ts` and `temper.ts` to `people/` too: 68 and 16 importers. The type `FenceKind` moves to `drive/`. `UpId` is done: part U5 moved it to `shops/upids.ts`.
- Left for this part by U4 and U5: `traffic/rides.ts` takes four types from `play/travel.ts` (`Departure`, `Passing`, `Standing`, `Vehicles`), and `shops/company.ts` takes the type `Trouble` from `traffic/temper.ts`.
- Nothing else merges while it runs.

Owns: Import lines in about 150 files

Done when: Shops import nothing from `play/` or `traffic/`.

#### U8 · Codemod 2: imports from the file itself

- 430 files import through `map/index.ts`, 385 of them values (counted again by part U0). Who wants a file of 124 lines gets 30,000.
- It rewrites 434 import lines. It follows the barrel, never the name: 16 names exist twice. One pair is in `map/` itself: `diceOf` of a spot (`spotdice.ts`, part U4, not in the barrel) and `diceOf` of a city (`code.ts`, in the barrel).
- The barrel stays for the package and the CLI.

Owns: Import lines in 430 files, and one rule in the guard: nothing in `src/` outside `map/` imports `map/index.ts`

Done when: No file inside the game imports through `map/index.ts`.

#### U1 · Codemod 3: values and types out of town.ts

- `carOf`, `BODY`, `SWIMS`, `boxesOf`, `boxOfCart` and the shared types go to small files.
- 57 files import values from `town.ts` today (counted again by part U0).
- This ends the circle of 31 files in `play/`, the last one in the game.

Owns: `play/town.ts` lines 155 to 527 and its last 70, and the importers

Done when: No circle of values in `play/`. The guard says zero for the whole game.

#### U9 · Types to small files, by folder

- Four lanes: play and casino; shops; map and traffic; draw.
- Circles of types only go away in shops, map, traffic and draw.
- What stays is around `Town` and `World`, by design. It carries no values.
- The files that use a moved type import it from the new place.

Owns: The type blocks of each folder. Not the hub files, not `traffic/flow.ts` and `people.ts` (Q3), and no file that a cut owns.

Done when: No circle with types is left in shops, map, traffic or draw. The guard records the number.

### Stage 3 · Contracts and the pilot

Each hub gets its lists. One feature, boat races, goes through all of them before the others follow.

| Part | Name                                     | Size | Who       | Level      | Waits for              |
| ---- | ---------------------------------------- | ---- | --------- | ---------- | ---------------------- |
| K0   | Visible first                            | S    | architect | high       | U1                     |
| K1   | The rules contract                       | L    | architect | extra high | K0                     |
| K2   | The network contract                     | M    | architect | extra high | K0                     |
| K3   | The screen contract                      | M    | architect | extra high | U1, L6                 |
| K4   | The player contract                      | M    | architect | extra high | U1                     |
| K5   | A step and a part for the page           | M    | architect | extra high | K1, K2                 |
| G3   | The guard learns the feature folder      | S    | coder     | high       | K1, K2, K3             |
| X0   | The pilot: boat races through every list | L    | architect | extra high | K1, K2, K3, K4, K5, G3 |

#### K0 · Visible first

- About 44 private and protected members of `Town` that other sections use become visible.
- The page and the open town replace some of them. The compiler wants those lines changed in the same PR.
- Nothing else changes.

Owns: Only the words `private` and `protected` in `play/town.ts`, `room/mirror.ts` and `room/city.ts`

Done when: It compiles, and every scene is the same.

#### K1 · The rules contract

- `System`: `begin`, `step`, `tick`, `has`, `wishOf`.
- `play/systems.ts`: seven lists, written by hand: `BEGINS`, `TICKS`, `BEFORE`, `STEERS`, `STAYS`, `SAILORS` and `AFTER`. The steps, before and after the cars. And who steers a car, police first.
- The two orders differ today, and ships are left out of one check. All of that stays exactly as it is.
- `Town.step` walks the lists. They are full from the start, with today's lines in today's order: the order of a step counts. A feature that moves goes into `SYSTEM_CLASSES` and changes its own lines to `town.systems.<name>`, at the same places. A system does nothing when it is made but keep the town.
- Events and the questions that differ per place stay named calls.
- The first line of the constructor of `Town` is `asksSide(garageOnRight)` (part U6). It stays before the first question about a safehouse. When it is missing nothing fails: the answer is just "left", and the lock does not see it, because no scene has a garage on the right. Only `play/den.test.ts` does.

Owns: `play/town.ts` (its one owner from here), `play/systems.ts`

Done when: Every scene is the same. A feature's step can be one line in the list.

#### K2 · The network contract

- `Host`, `PageHost` and `WirePart`.
- The city's lookups are no longer private.
- `room/parts.ts`: one list of the 24 stretches of a message, in the order of the bytes, with today's names in it. A feature that moves takes the place of its own line. `near()` and the page's `hear` walk the ones that moved, after what they do today.

Owns: `room/city.ts`, `room/wire.ts`, `room/mirror.ts`: one small PR

Done when: The three network cuts can start side by side.

#### K3 · The screen contract

- `HudPart`, `Drawer` and a sound part. The lists are empty, and the screen, the drawing and the sound walk them.
- The weather of a page becomes helpers that the live page and the door of the scenes both call. Today `src/scenes/door.ts` holds a copy of the clear sky at the start and of the grip and wave updates of `draw/view.ts`; they must not drift apart.
- The fields of `CityView` become small state objects, so its parts can be cut.
- `CityView.add` calls `asksSide(garageOnRight)` when the city is whole, before its traffic (part U6). It stays there, and never moves to the constructor: `cli/page.ts` makes its view while it loads. Only `draw/den.test.ts` sees it when it is missing; the player's page and the map maker have no test of their own for it.

Owns: `draw/view.ts` lines 293 to 448, the types in `designer/play.tsx`, the new list files

Done when: The four screen cuts can start side by side.

#### K4 · The player contract

- A `Part` for `World` and `Indoors`, as `Fight` and `Hideout` are today: `play/part.ts`. With state of its own a section becomes a part. Without, it becomes functions that get `me` first.
- Shared private members become visible.

Owns: `play/world.ts`, `play/indoors.ts`

Done when: A section of `world.ts` can move out as one part.

#### K5 · A step and a part for the page

- A system may have a step for a guest's page. The page walks those.
- Today the page never calls the town's step, and replaces 103 methods by hand.
- A feature's page part says what the page sends instead of doing.

Owns: `Mirror.step` in `room/mirror.ts`, `play/systems.ts`

Done when: Every scene is the same on all three pages.

#### G3 · The guard learns the feature folder

- A feature never imports another feature.
- Inside a folder the file name says the layer: rules, wire, host, page, draw, sound, hud.
- The page for agents describes the folder, before the first one exists.
- Two nets of the proof of part U0 stay as permanent checks, since the proof itself compares two commits and is not run for ever (from the report of part U1). One: no new `export … from` outside a list of those that exist today, so that nobody takes a name through a re-export of its old home; count them with the tree, not by text. Two: `import type` that became a value import while it is only used as a type is an error in lint (`useImportType` in `biome.json`, a warning today; one place to fix first, `play/army.test.ts:13`). That file is for all games: the lead asks the owner first.
- The guard prints "(allowed for now)" behind a count, also behind a 0. It shows that only when the count is above 0.
- `scripts/refactor/shared/` stays until the last cut: every later move can use it as its own `--verify`.

Owns: `scripts/check-structure.mjs`, `games/crime-or-die/AGENTS.md`

Done when: A feature folder that breaks a rule is red.

#### X0 · The pilot: boat races through every list

- `features/races/`: types, rules, wire, host, page, draw, sound, hud and tests. Its scene stays in `scenes/water/race.ts`: the lock puts only that folder in the base (part G3).
- Races take part in the start of a town, the step, who steers, the check on empty cars, damage and the quota. The page replaces some of it. All of that goes through the lists.
- Tests pin it: the order things are made in, the phases on host and page, who steers, and who calls whom.
- A forward stays on the town until every caller uses the list.
- What is wrong in a contract is fixed here, before 34 features follow.

Owns: `features/races/` (new), the race lines in the hubs

Done when: Races go through every list, and every scene is the same. Their lines in the actions and the map marks move with F5 and F6.

### Stage 4 · Cut the hubs

Moves only. Each hub file has one owner who makes the edits in it. No fixes merge here. Then you play preview 1.

| Part | Name                                           | Size | Who       | Level      | Waits for                                                        |
| ---- | ---------------------------------------------- | ---- | --------- | ---------- | ---------------------------------------------------------------- |
| H1   | town.ts: loose cars and trailers               | M    | coder     | high       | K1                                                               |
| H2   | town.ts: who sits in a car, police on the road | M    | coder     | high       | K1                                                               |
| H3   | town.ts: crashing and rolling                  | M    | coder     | high       | K1                                                               |
| H4   | town.ts: blows and shots at people             | M    | coder     | high       | K1                                                               |
| H5   | town.ts: walls and glass                       | M    | coder     | high       | H1                                                               |
| H6   | town.ts: piers and boats                       | M    | coder     | high       | H2                                                               |
| H7   | town.ts: blasts and fire                       | M    | coder     | high       | H3                                                               |
| H8   | town.ts: who is here, shops and selling        | M    | coder     | high       | H4                                                               |
| H9   | world.ts: the easy parts                       | M    | coder     | high       | K4                                                               |
| H10  | world.ts: the rest                             | M    | coder     | high       | H9                                                               |
| H11  | indoors.ts                                     | M    | coder     | high       | K4                                                               |
| N1   | wire.ts in parts                               | L    | coder     | extra high | K2                                                               |
| N2   | hear() as a table                              | M    | coder     | high       | K2                                                               |
| N3   | mirror.ts: the pieces of features              | M    | coder     | high       | K5                                                               |
| N4   | What a page gets and hears, by part            | M    | coder     | extra high | N1, N2, N3                                                       |
| N6   | page.ts and game.ts: what each feature wires   | M    | coder     | extra high | N3                                                               |
| S1   | play.tsx and top.tsx in parts                  | L    | designer  | high       | K3                                                               |
| S2   | draw/play.ts as a list of drawers              | M    | coder     | high       | K3                                                               |
| S3   | view.ts: build, camera, rooms, patches         | M    | coder     | high       | K3                                                               |
| S4   | designer.css in ten slices                     | S    | designer  | high       | L9                                                               |
| S5   | The passes of one frame                        | L    | architect | extra high | S2, S3                                                           |
| S6   | Sound as lists                                 | S    | coder     | high       | K3                                                               |
| S7   | enliven joins the drawers                      | S    | coder     | high       | S2, S3                                                           |
| W1   | The hubs are cut                               | S    | lead      | —          | H5, H6, H7, H8, H10, H11, N4, N6, S1, S4, S5, S6, S7, U9, X0, L8 |
| P1   | You play preview 1                             | S    | you       | —          | W1                                                               |

#### H1 · town.ts: loose cars and trailers

- About 390 lines to `play/town/cars.ts`, `lifting.ts` and `trailers.ts`. The second is what a hook or a fork takes: nobody had that section.
- Free functions. A thin method with the same name stays on `Town`.
- Four agents take two cuts each: H1 then H5, H2 then H6, H3 then H7, H4 then H8. They merge in the order H1 to H8: all eight edit the same 86 import lines. H2, H3 and H4 can be built side by side, because each makes its move again by the program on the new develop.
- **How all eight do it:** a plan with `section({ … })` in `scripts/refactor/part-plans-town.mjs`. State stays a field of `Town`. Every name keeps its line, but for what is `hidden`.
- **What each part below needs** was tried in memory for all eight, one after the other, before the first one moved. `outside`, the constants that go along, is **in the order of the file**, or the proof stops. When an earlier part took one of them already, it is an import and not in the list.

Owns: The new files. Its three sections of `town.ts` are edited by the owner of that file.

Done when: Every scene is the same. `mirror.ts` is not touched.

#### H2 · town.ts: who sits in a car, police on the road

- About 240 lines, in two files: who sits in them, and the police in the air and on the road.
- Free functions. A thin method stays on `Town`.
- **First file:** `floorBeside` `joins` `letOut` `shootsInto` `fallsOut` `empties` `flee` `board` `mend` `respray` `hasSiren` `heal` `crewed`. It needs nothing.
- **Second file:** `flying` `covered` `hitAir` `rains` `patrolCar` `spikes`. `heads` for the section that begins at `patrolCar`, `takes` for `covered`, `outside`: `CROWN`.
- **First a small PR:** `crosses` is exported and `play/war.test.ts` takes it, so the tool does not move it, and `spikes` needs it. It goes to a small file of its own.

Owns: The new files, and its sections of `town.ts` through the owner

Done when: Every scene is the same.

#### H3 · town.ts: crashing and rolling

- About 340 lines, from "Driving into things" and from the section that is named fire in a building.
- The page makes `crush` and `bang` do nothing. So moved code calls `town.crush()`, never the free function.
- **Members:** `land` `heave` `grinds` `landed` `rammed` `crash` `nick` `dent` `pins` `bumps` `meet` `reels` `roll` `slide`
- **Needs:** `named` for `heave`, because there is an import with that name, and for `landed`, because `heave` has a value with that name. `outside`: `TRAM_TOUGH` `OFF_BIKE` `CRUSHES`.
- **Two files:** `crashing.ts` from `rammed` to `meet`, and `rolling.ts` for `land` `heave` `grinds` `landed` `reels` `roll` `slide`.
- `landed` is `hidden`. The tool stops at that name in `play/fight.ts` and in `packages/react`, which is about something else: `others` in the plan says why.
- `trains` is state, so it stays a field of `Town`, right above the heading of `crashing.ts`.

Owns: The new files, and its sections of `town.ts` through the owner

Done when: Every scene is the same.

#### H4 · town.ts: blows and shots at people

- About 200 lines.
- Free functions. A thin method stays on `Town`.
- **Blows, `blows.ts`:** `runDown` `wrongs` `knockDown` `punch` `bashes` `mugs` `detour` `wayRound` `keepOut` `strike` `shove`. `hidden`: `wrongs` `bashes`. `named` for `detour`, `outside`: `FORGETS` `IN_A_ROW` `BASHES` `BASHED`. `PERSON` went along with H5, so it is an import from `play/town/rubble.ts`.
- **Shots, `gunfire.ts`:** `shootsAt` `crack` `dice` `launch` `bombards`. `takes` for `shootsAt`. `dice` keeps its line: `mugs` throws them too.
- `tally` of H8 takes `FORGETS`, `PAYS_AGAIN` and `IN_A_ROW` from `blows.ts`.

Owns: The new files, and its section of `town.ts` through the owner

Done when: Every scene is the same.

#### H5 · town.ts: walls and glass

- About 330 lines, from a section that is named fire in a building today. H3, H6 and H7 take the rest of it.
- **What breaks and what it pays, `rubble.ts`:** `smash` `isSeen` `together` `isOut` `throughWindow` `tearDown` `rubble` `fells` `paysOut` `throwsDown`. `takes` for `isSeen` and `isOut`, `outside`: `SMASHED` `PERSON` `CHAIN` `sortOf` `clamp`.
- **Through it, `walls.ts`:** `over` `breakIn` `blowsOpen` `bitesInto` `ram` `wrecks`. `hidden`: `blowsOpen` `bitesInto`. `outside`: `THROUGH` `WEAK` `ONE_BLOW` `ALONG` `sameBlow` `Pair` `within`.
- What others need of it, `town.ts` and the cuts after this one take from `rubble.ts`: `SMASHED` and `clamp` for H6, `CHAIN` for H7, `PERSON` for H4 and H8.

Owns: The new files, and its section of `town.ts` through the owner

Done when: Every scene is the same.

#### H6 · town.ts: piers and boats

- About 360 lines, in two files. The state of the berths stays on `Town`, like all other state.
- **Piers, `piers.ts`:** `isSturdy` `splinter` `hangsLoose` `castsOff` `isAfloat` `slips` `comesOff` `goesAdrift` `liesOn` `ploughs` `trample`. `hidden`: `castsOff` `liesOn`. `takes` for `trample`, `outside`: `PLOUGHS` `Spot`. `SMASHED` and `clamp` come from `rubble.ts`.
- **Boats, `boats.ts`:** `goesUnder` `berth` `waterDoors` `docks` `mooringNear` `boatsNear` `marinas` `berthAt` `drifts` `moors` `sails`. `named` for `drifts`, `takes` for `berthAt`, `outside`: `TOWERS` `SOFT` `OVER`. It takes the type `Spot` from `piers.ts`.
- `ploughs` keeps its line, because `sails` stands in the other file, and `docks` because the constructor calls it.
- State stays: `sturdy`, `rafted`, `byWater` and `havens` are visible now.

Owns: The new files, and its sections of `town.ts` through the owner

Done when: Every scene is the same.

#### H7 · town.ts: blasts and fire

- About 280 lines.
- **Fire and water, `fire.ts`:** `torch` `fall` `light` `scald` `hosesFor` `flames` `kindles` `unboxes` `kindle` `blaze` `jetOf` `spray`. `outside`: `CANNON`.
- **Shots and explosions, `blasts.ts`:** `bang` `boom` `tears` `burn` `explode` `burst`. `hidden`: `explode`, `heads` for the section that begins at `burn`, so this one goes second. It takes `CHAIN` from `rubble.ts`.
- `fall` was in no part. It shares `torched` with `torch`, so it went along here.
- `burn` and `blaze` cannot be `hidden`: `play/townstep.test.ts` listens to them. State stays: `banged`, `torched` and `lastTram` are visible now.

Owns: The new files, and its sections of `town.ts` through the owner

Done when: Every scene is the same.

#### H8 · town.ts: who is here, shops and selling

- About 350 lines, in two files.
- The page replaces 23 methods here. So it merges last of the eight.
- **Who is here, `guests.ts`:** `closest` to `looseFrom`, `driverOf` to `isHeld`, `earn` `leaveBag` `grab` `bags` `tuneOf` `harms` `jumped`. `named` and `takes` for `tuneOf`. `isCarOf` stays, because it takes any number of cars, and `shared` stays, because it reads and writes.
- **Eight stay, together under one line:** `pay` `lose` `ends` `rob` `deposit` `spends` `deals` `betters`. The town does nothing with those: a page or the host does.
- **Shops and selling, `shops.ts`:** `isFloored` `tally` `remembers` `opens` `leaves` `welcomes` `runsDry` `cut` `brawl` `brawled` `reaches` `sell` `loadsUp` `unloads` `trade`. `takes` for `tally` and `brawled`, `heads` for the sections that begin at `leaves` and `sell`. It takes the seconds of `tally` from `blows.ts` and `PERSON` from `rubble.ts`.
- State stays: `far`, `steps`, `brawls` and `fallen` are visible now.

Owns: The new files, and its sections of `town.ts` through the owner

Done when: Every scene is the same. `town.ts` is about 1,800 lines. It was 1,200 in the first plan, but a line that stays costs three, and there are about 150 of them. They go with the feature parts of stage 6.

#### H9 · world.ts: the easy parts

- Teleports, the hold-up, mooring, climbing, selling, health.
- Each becomes a part, made with `new Part(this)`.

Owns: Those sections of `world.ts`, new files in `play/world/`

Done when: Every scene is the same.

#### H10 · world.ts: the rest

- Getting in and out, decks, transit.
- Walking and the wheel go last: they are the centre.
- Part K4 counted what must stay on the player: names that others use, the order of a step, and what makes a player. It expects 1,000 to 1,150 lines at the end, not under 800.

Owns: Those sections of `world.ts`

Done when: `world.ts` holds only what K4's report says must stay. The report of this part names what is left, with the lines.

#### H11 · indoors.ts

- Teleports, casinos, hospitals, banks and warehouses, hotels.
- Buying goes last: it uses eight private members of other sections.

Owns: `play/indoors.ts`, new files in `play/indoors/`

Done when: `indoors.ts` is under 600 lines.

#### N1 · wire.ts in parts

- The same bytes. The old file re-exports, so nothing else changes.
- One writer and one reader keep the order, and what the lists share: the place in the 2,100 bytes, and the counts the host gets back.
- Cars, walkers, pose and controls stay central, with one owner.

Owns: `room/wire.ts`, new files in `room/wire/`

Done when: Every stored message of L5 is the same, byte for byte.

#### N2 · hear() as a table

- 65 kinds of report in one switch of 460 lines become nine files: driving, fight, money, crime, breaking, boats, life, police, casino.
- A forgotten case no longer compiles.
- The check on handcuffs stays in front of all of them.
- `Visitor`, `OpenTown` and the save move to their own files.

Owns: `room/city.ts`, new files in `room/hear/`

Done when: The switch is gone, and `city.ts` is about 1,000 lines. What a page gets, some 260 of those, is part N4's.

#### N3 · mirror.ts: the pieces of features

- Events; decks and cranes; oil and rafts; the helicopter; job, race and casino.
- No override moves yet.

Owns: `room/mirror.ts`, new files in `room/mirror/`

Done when: Every scene is the same.

#### N4 · What a page gets and hears, by part

- The lists that are central today become parts, with one owner: cars, walkers, pose.
- The order on the page is not the order of the bytes. Both stay in one place.
- Numbers for things are handed out at first mention: the order of `near()` must not change.

Owns: `near()` in `room/city.ts`, `hear` in `room/mirror.ts`, `room/parts.ts`

Done when: The stored messages are the same. A new list is one part.

#### N6 · page.ts and game.ts: what each feature wires

- `page.ts` is the eleventh most edited file.
- Head fields, events for the board and actions: by part, not by hand in `page.ts` and `game.ts`.
- The version number, the order of a tick and the reading of controls stay central.

Owns: `room/page.ts`, the wiring in `room/game.ts`

Done when: A new feature edits neither file.

#### S1 · play.tsx and top.tsx in parts

- Input, law news, apps, labels and toasts, footer: each its own file.
- The HUD list is filled. Class names do not change.
- The sheet is ten slices since part S4 (`designer/sheet/`, with a README). This part changes its own: `hud`, `phone`, `street`, `shop`, `weapons`, `health`. The slice `narrow` holds rules for all of them, so this part and Q6 meet there: one owner at a time.

Owns: `designer/play.tsx`, `designer/top.tsx`

Done when: `play.tsx` is under 400 lines. The HUD text pin and the pictures are the same.

#### S2 · draw/play.ts as a list of drawers

- Boats and cars, swimmers and mess, fire and water, the player, the others: each a file.
- `draw/drawers.ts` keeps today's order.

Owns: `draw/play.ts`

Done when: The boxes that are drawn are the same, byte for byte.

#### S3 · view.ts: build, camera, rooms, patches

- Four moves that are almost pure, after K3 made the state objects.
- `enliven` moves to a file of its own.

Owns: `draw/view.ts`, but not `draw()`

Done when: `view.ts` is about 1,100 lines.

#### S4 · designer.css in ten slices

- One index file imports the slices in today's order. Nothing moves in the cascade.
- Load order differed once between the dev server and the real build. So no part imports its own slice yet.
- Two files load the sheet today: the game's board and the map maker. Both load the index.

Owns: `designer/designer.css`

Done when: The slices joined are the old file, byte for byte. The pictures of L7 are the same.

#### S5 · The passes of one frame

_High risk._

- `draw()` is 655 lines and changes shared state halfway.
- One `Frame` object. The ground is painted in order, without depth: that order stays in one list.
- One agent. The riskiest cut.
- The pieces that S3 cut out take the type `CityView`, so they are in a circle of types with `view.ts`: see `typeCircles` in `structure.json`. When `draw()` is cut it is known what each piece needs: ask then whether an interface takes `view.ts` out of its circle.
- `viewsteps.json` has the names of the fields of `Laid` in it, in their order, and `teststeps.ts` finds the state objects as direct fields of the view.

Owns: `draw()` in `draw/view.ts`

Done when: `view.ts` is under 600 lines. The calls to the graphics card and the pictures of L7 are the same.

#### S6 · Sound as lists

- `Ears`: one entry per feature. `Hums` has that shape already.
- Same call order: both share one dice function.

Owns: `sound/ears.ts`, `sound/hums.ts`

Done when: The sound tests pass unchanged.

#### S7 · enliven joins the drawers

- `enliven` calls the drawing of each feature. It becomes entries in the list of drawers.
- S3 puts `draw/enliven.ts` in the circle of types of `view.ts`. It goes out of `typeCircles` when nothing in there takes the view any more.
- Three mistakes in `enliven` that no test sees, so look at them by hand: `park` before `flow.advance`, `alive.sails` set after `alive.fill`, and `bites` that are not emptied. A fourth is in `runPlay` (`draw/viewcamera.ts`): `ships.clock` set after `play.step`.
- `drawOthers` is called in `enliven`, right after the list. When the others get an entry of their own, that line goes in the same pull request, or they are drawn twice.

Owns: `draw/enliven.ts`, `draw/drawers.ts`

Done when: The boxes that are drawn are the same.

#### W1 · The hubs are cut

- The long evening, the bots, the pictures and the speed run again on that commit.
- A small PR from that exact commit gets the label `preview`. The lead owns it and its reruns.
- You get the link. Fixes may merge again.

Owns: The preview PR

Done when: Preview 1 is ready, and you have the link.

#### P1 · You play preview 1

_Needs you._

- 15 minutes, with a guest: drive, shoot, a shop, a casino game, a boat. Is anything plainly broken?
- Nothing waits for you: the refactor goes on.
- A problem you find gets a follow-up PR.

Owns: Nothing.

Done when: You played, and each thing you found has a PR.

### Stage 5 · Families

A list for things of one kind, so two agents can add two of them.

| Part | Name                                     | Size | Who      | Level      | Waits for        |
| ---- | ---------------------------------------- | ---- | -------- | ---------- | ---------------- |
| F1a  | Casino games as a list: the rules        | L    | coder    | extra high | U1, L3d, L5      |
| F1b  | Casino games as a list: screen and sound | M    | designer | high       | F1a, L7          |
| F2   | Shop kinds, one file per group           | M    | coder    | high       | U1, U5, L3d      |
| F3   | Jobs as a list                           | M    | coder    | high       | U1, U10, L3d, L5 |
| F4   | Police units and police cars             | M    | coder    | high       | U1, U10, L3c, L5 |
| F5   | Actions and places                       | M    | coder    | extra high | U1, K4           |
| F6   | Phone apps, boards and map marks         | M    | designer | high       | S1               |
| F7   | Weapons and vehicles                     | L    | coder    | extra high | W1, F2           |
| F8   | Map pins by island                       | M    | coder    | high       | U1, C2, L5       |

#### F1a · Casino games as a list: the rules

- First a scene for the casino games that have none: roulette, baccarat and the money wheel, each up to a bet and its view. The scenes of L3d play three kinds of game, and nine games are not covered.
- A game is named by hand in seven places today.
- `GameDef` and `GAMES`: seats, maker, winnings, cheating. The view type follows from the list.

Owns: `play/casinos.ts`, `casino/table.ts`, `casino/seats.ts`, `casino/moments.ts`

Done when: A new game adds one line to the list on the rules side.

#### F1b · Casino games as a list: screen and sound

- Sister lists for `designer/casino.tsx` and `sound/tables.ts`. So the rules never load React.
- Furniture in a draw list: `gamethings.ts` (1,028 lines) is cut by game. Shared table CSS as one family file.

Owns: `designer/casino.tsx`, `sound/tables.ts`, `designer/casino.css`, `draw/gamethings.ts`

Done when: A new game is its own folder, and one line in three lists.

#### F2 · Shop kinds, one file per group

- Six files by sector, and one list in exactly today's order.
- The roll over all kinds stays as it is. Changing it would change every city.

Owns: `shops/kinds.ts` (2,012 lines)

Done when: `kinds.ts` is a list of under 100 lines. Every city has the same shops.

#### F3 · Jobs as a list

- `{ id, card, giver, start }`. Three places in `jobs.ts`, plus `givers.ts` and `oddjobs.tsx` today.
- New jobs go at the end: the number travels.

Owns: `play/jobs.ts`, `play/givers.ts`, `room/oddjobs.tsx`

Done when: A new job is one file and one line.

#### F4 · Police units and police cars

- Units: `{ tick, has, unitOf }`, in order of priority.
- Cars: one table `{ name, armour, when }`. The tank touched 39 files.

Owns: `play/police.ts`, `play/patrol.ts`, `play/law.ts`

Done when: A new unit is one file and one line.

#### F5 · Actions and places

- Actions: one ordered list of `(world) => Action[]`. The order decides who gets a shared key.
- Places: `{ group, spot, go }` per kind.

Owns: `play/actions.ts`, `play/places.ts`, `designer/actionwheel.tsx`

Done when: The bots press the same things in the same order.

#### F6 · Phone apps, boards and map marks

- An app is one entry. Five apps live in `play.tsx` today.
- One list of marks for the small and the big map. Today each mark is written twice.

Owns: `room/apps.tsx`, `room/Board.tsx`, `designer/phone.tsx`, `designer/citymap.tsx`

Done when: A new app is one file and one line.

#### F7 · Weapons and vehicles

- A weapon is named in 14 to 24 files, the town and the world among them. It becomes one definition, read by rules, shops, drawing, sound and HUD.
- Vehicles are cheap already. New ones go at the end of `FLEET`. One trap, found by G2: the traffic picks only from `VEHICLES`, the first group of `FLEET`, so a new car that drives around by itself cannot be added without renumbering all later vehicles. This part writes that down and changes nothing: a fix would change the bytes.
- It goes in before the 34 features move: they use weapons.

Owns: `arms.ts` and the files that name each weapon

Done when: A new weapon is one file and one line.

#### F8 · Map pins by island

- One city code pins everything today. So two branches that change the map always clash.
- A pin per island comes next to it. The pin of the whole city stays.
- Spot numbers are written out in blocks, with today's numbers.
- The map version itself changes later, as you decided: M1.

Owns: `map/types.ts` (the spot list), the pins in the map tests

Done when: A change to one island changes one pin. The city codes are the same.

### Stage 6 · Feature folders

34 features, each its own PR. Each takes its lines out of the hubs, so the hub owners merge two or three at a time.

Every feature part is named `Folder: <name>`, is size M, is done by a coder and is at level high (X13 and X32: extra high). `<dir>` is its folder in the table below. A note in the table is the first item of what the part builds.

Each feature builds:

- Its rules, network, page, drawing, sound and HUD move into `features/<dir>/`.
- The town's forwards and the page's overrides for it move along.
- Its lines in the hubs are taken out by the owners of those files, two or three merges at a time.

Owns: `features/<dir>/` (new), and its own lines in the hubs and the lists. Nothing from `map/`: the map stays its own layer.

Done when: No hub file names it, but for one line in each list. Every scene is the same.

Each one waits for W1, X0, F5, F6 and F7, and for what the table adds. **The first six (X16, X04, X02, X01, X12 and X26) do not wait for F7:** on 1 January 2027 that part added a made-up weapon for real, and none of the 12 files that it needed is theirs. They do meet it: burglary takes the type `Find` and names weapons, hold-ups ask `isWeapon`, and `play/fight.ts` tells the callers of a shot and asks about bins and docks. So F7 keeps those names as they are, and who has to change `fight.ts` asks the lead first.

| Part | Folder      | Name                      | Also waits for | Note    |
| ---- | ----------- | ------------------------- | -------------- | ------- |
| X01  | holdups     | Hold-ups                  | —              | —       |
| X02  | burglary    | Burglary                  | —              | —       |
| X03  | jobs        | Jobs                      | F3             | —       |
| X04  | callers     | In and out of the shops   | —              | X04 (7) |
| X05  | casino      | The casino house          | F1b            | —       |
| X06  | warehouses  | Warehouses                | —              | —       |
| X07  | ships       | Container ships           | —              | —       |
| X08  | oil         | Oil                       | —              | X08 (1) |
| X09  | ferrycars   | Ferry cars                | —              | —       |
| X10  | boats       | Boats and mooring         | X07, X09, X11  | —       |
| X11  | rafts       | Rafts and beaches         | —              | —       |
| X12  | docks       | Docks and cranes          | —              | —       |
| X13  | police      | Police                    | F4             | X13 (2) |
| X14  | helicopters | Helicopters               | F4             | —       |
| X15  | army        | Army and tanks            | F4             | —       |
| X16  | bins        | Hiding in bins            | —              | —       |
| X17  | none        | The prison                | —              | X17 (9) |
| X18  | fire        | Fire and hoses            | —              | —       |
| X19  | shells      | Shells and weapons        | —              | X19 (3) |
| X20  | glass       | Glass and wreckage        | —              | —       |
| X21  | ragdolls    | Ragdolls                  | —              | —       |
| X22  | none        | People in shops           | —              | X22 (4) |
| X23  | drivein     | Driving into buildings    | —              | —       |
| X24  | health      | Health and hospitals      | —              | —       |
| X25  | safehouses  | Safehouses                | —              | —       |
| X26  | banks       | Banks                     | —              | —       |
| X27  | hotels      | Hotels                    | —              | —       |
| X28  | transit     | Trams, metro and stations | —              | —       |
| X29  | none        | The railway               | —              | X29 (9) |
| X30  | garages     | Garages and tuning        | —              | —       |
| X31  | dealers     | Buyers and wanted cars    | —              | —       |
| X32  | day         | The day, quota and saves  | —              | X32 (5) |
| X33  | finds       | Finds and cash bags       | —              | X33 (8) |
| X34  | hitlist     | The hit list              | —              | X34 (6) |

The notes:

1. **X08:** Oil and rafts share one flag byte: they stay one network part.
2. **X13:** The biggest: the town names it 41 times. `police.ts` and `patrol.ts`, 1,100 lines each, are cut here.
3. **X19:** `fight.ts` (971 lines) is cut here, by subject: 428 lines are left, and seven pieces stand in `play/fight/`. Fighting is what a player does, so it stays in `play/`. The folder `features/shells/` is for what flies, explodes or burns on the ground.
4. **X22:** `shops/inside.ts` (937 lines) is cut here, by subject, into `shops/inside/`. **It has no folder in `features/`:** people in shops belong to the building. Everybody indoors asks `Inside`, and `features/callers/` takes values from `visits.ts` and `comings.ts`, which a feature may not do from a feature. What was left for a folder was one file of 61 lines, `play/scuffles.ts`, and that is a part of who plays. Row 42 of [the decisions](decisions.md).
5. **X32:** Jobs and the quota meet in the same lines of a tick: the owner of `game.ts` merges them one after the other. **The run of days is the round itself, and stays in the core:** `play/run.ts` says what others may ask of it, and
   `room/run.ts` how it goes on. Only what somebody sees and does of a day is in `features/day/`. The saves stay in `room/`, and what they did in all their lives (`stats`) is no part of a day.
6. **X34:** Found by part F6 on 1 January 2027: it has marks, an app, a line at the top and a part of the round, and stood nowhere in this plan. All of it is in `features/hitlist/` now.
7. **X04:** It was called "Phone callers" here. It is everybody who walks in and out of the shops, and who runs out of one and calls the police.
8. **X33:** It was called "Snow and cash bags" here, with a folder `snow`. The snow was the job Snow Day, and that moved with the jobs (X03). What is left is what lies on the street to pick up, and the bags with cash.
9. **X17 and X29 have no folder either.** The prison is a building with people in it: the police bring nobody there, and waking up in it is the code of a hospital bed, in `features/health/`. The railway is a piece of the map with trains on it, and what a player meets of it is in `features/transit/`. Row 43 of [the decisions](decisions.md).

The order, from the pilot:

- **First, side by side:** X16, X02, X04 and X01, which are small and hardly touch each other. With them X12 (state that only a page has) and X26 (a bit of everything). What they found is in [the guide](moving-a-feature.md). None of them had a sound of its own: X14 will be the first.
- **Not at the same time:** X08 with X11 (one flag byte), X02 with X27 (hotel rooms), X13 with X17, X30 with X31, X03 with X34 (`draw/jobs.ts`), X25 with X26 (`features/banks/player.ts`), X17 with X24, and X24, X25 and X27 with each other (indoors).
- **X10 after X07, X09 and X11.** Nearly everything on the water asks it.
- **X14, then X15, then X13** (from part F4). The army drives in the cars of the police, so it goes out of `police.ts` and `patrol.ts` before those are cut. `Patrol` itself stays in `play/`: both use it, and a feature may not take from another one.

#### X7 · What is left is the core

Size M, done by 1 coder, high. It was the lead's own: see row 44 of [the decisions](decisions.md).

Waits for: X01, X02, X03, X04, X05, X06, X07, X08, X09, X10, X11, X12, X13, X14, X15, X16, X17, X18, X19, X20, X21, X22, X23, X24, X25, X26, X27, X28, X29, X30, X31, X32, X33, X34

- `mirror.ts`, `city.ts` and the wire core: each under 800 lines.
- `town.ts`: about 930 lines. A page replaces 51 of its methods, and the owner's device 9 more, so those have to stay on it. That is what part V2 takes away.
- `play/world.ts` and `scenes/door.ts`: under 1,000 lines. Before the door is cut, tests prove that the lock still bites.
- The race lines that the pilot left in the actions and the map marks are moved.
- Test times are measured again.

Owns: The four hub files

Done when: No feature is named in a hub file, but for one line in each list. Two places do not count, because each call there has a reason to stand where it stands (counted by X12):

- **`take` in `room/city.ts`,** where the host takes in what a player did: phone callers (`callers.loud`), bins (`v.binned`), police (`police.forgives`), fire (`mess.ignite`) and docks (`lifts`).
- **`controls` in `room/mirror/saying.ts`,** where a page reports it: ferry cars (`at`) and docks (`k`).

The rest in there is the core itself: how somebody stands (the pose, with `burns`, `sprays` and `helmet`), and whether a shot goes out of a shop.

### Stage 7 · The quiet giants

Big files that few PRs touch. Each file is one PR, so this runs with whoever is free.

| Part | Name                              | Size | Who      | Level  | Waits for                      |
| ---- | --------------------------------- | ---- | -------- | ------ | ------------------------------ |
| Q1   | Shops                             | M    | 2 coders | medium | U1                             |
| Q2   | The map                           | L    | 3 coders | medium | U1                             |
| Q3   | Traffic and people                | M    | 2 coders | medium | U1, U3                         |
| Q4   | Drawing                           | L    | 3 coders | medium | U1, L7                         |
| Q5   | Rules, cars and score             | M    | 2 coders | medium | F7, N6                         |
| Q6   | The map maker gets its own folder | M    | designer | high   | S4, U1, F1b                    |
| Q7   | Big test files                    | M    | 2 coders | medium | C3, U1                         |
| Q9   | Everything around it still works  | M    | coder    | high   | X7, Q1, Q2, Q3, Q4, Q5, Q6, Q7 |

#### Q1 · Shops

- `streets.ts` 1,929; `games.ts` 1,040; `stationbig.ts` 935; `layout.ts` 856.
- `inside.ts` is cut by subject in part X22, in stage 6.

Owns: Those four files

Done when: None is over 800 lines.

#### Q2 · The map

- `transit.ts` 1,721; `designs.ts` 1,194; `quays.ts` 1,161; `settings.ts` 1,089; `airplans.ts` 1,059; and four of 880 to 955.
- `buildLots` is one function of 710 lines: a context object, and one handler per kind of block.

Owns: Those nine files

Done when: None is over 800 lines. The city codes are the same.

#### Q3 · Traffic and people

- `people.ts` 1,383; `flow.ts` 1,258; `works.ts` 903; `folk.ts` 879.
- Their types move here, not in U9.

Owns: Those four files

Done when: None is over 800 lines.

#### Q4 · Drawing

- `art.ts` 1,427; `shopthings.ts` 1,319; `vehicles.ts` 1,311; `shaders.ts` 1,165; `folk.ts` 1,160; and four of 813 to 947.
- A file that is only a table of data may stay whole: the lead says which.
- `gamethings.ts` goes with the casino list, in F1b.

Owns: Those nine files

Done when: None is over 800 lines, or the lead named it as data.

#### Q5 · Rules, cars and score

- `drive/vehicles.ts` 1,083; `nearby.ts` 978; `score.ts` 901; `room/game.ts` 885; `casino/baccarat.ts` 858.
- The police files are cut with their feature, and `fight.ts` by subject, in stage 6 (X13 and X19).

Owns: Those five files

Done when: None is over 800 lines.

#### Q6 · The map maker gets its own folder

- `Designer.tsx` (1,650 lines) is cut, and it goes to `maker/` with nine files more and their CSS.
- Players no longer load the map maker's 850 lines of CSS.
- The export `./designer` in `package.json` moves along. So do three worker paths written as text, in `Board.tsx`, `worldmap.tsx` and `Designer.tsx`.
- Checked in the real build: both pages load, on desktop and phone, and the worker starts.
- Its slices of the sheet are `page`, `trips` and `map` (part S4), and its share of `narrow`, which S1 uses too: one owner at a time. `designer.css` is an index with `@import` lines, and the build adds a fallback where a rule uses `color-mix`: a slice that moves to another sheet has to be compared in the built CSS, not only in its source.

Owns: The ten map maker files, three CSS slices and its share of `narrow`, one line in the game's `package.json`, the three worker paths

Done when: `designer/` holds only the game screen. The pictures are the same.

#### Q7 · Big test files

- `dome.test.ts` 767; `police.test.ts` 722; `room.test.ts` 717; `world.test.ts` 613.
- Cut by subject. The same tests.

Owns: Those four files

Done when: No test file is over 600 lines or 60 seconds.

#### Q9 · Everything around it still works

- What uses the game from outside: the exports in `package.json`, the CLI, level files, the host tools, the test helpers, and the arcade games with their engines.
- Each is started once, in the real build.

Owns: Nothing, but what it finds

Done when: A list of six checks, all passed.

### Stage 8 · The close

The last measure, your last preview, and the word that nothing is open.

| Part | Name                      | Size | Who  | Level | Waits for |
| ---- | ------------------------- | ---- | ---- | ----- | --------- |
| C7   | The final measure         | S    | lead | —     | X7, Q9    |
| P2   | You play the last preview | S    | you  | —     | C7        |
| D1   | Done: nothing is open     | S    | lead | —     | P1, P2    |

#### C7 · The final measure

- Twenty runs of CI. The speed again. Files, circles, and hub files per PR.
- Every number at the top of this page becomes measured.
- Hub files per PR can only be counted on the first 20 feature PRs after the refactor: the lead counts them then.

Owns: This page

Done when: Four of the five goals show a measured number.

#### P2 · You play the last preview

_Needs you._

- A preview of the last commit, with the label `preview`.
- What you find is compared with release 0.7.0, the last one from before the refactor. What the refactor did gets a follow-up PR. The rest
  becomes an issue on GitHub, for after it (decision 45).

Owns: Nothing.

Done when: You played, and say that it counts as done.

#### D1 · Done: nothing is open

- Every follow-up from the two previews for something that the refactor did is merged. Nothing from the refactor is left to fix.
- The lead tells you. You start feature threads again, yourself.
- The lead reminds you of two things: the refactor standards you want to set, and the new map version.
- The list of old bugs is on GitHub as issues.

Owns: Nothing.

Done when: You have the message.

### Stage 9 · Later

Not in this go. Each of these gets its own go.

| Part | Name                                | Size | Who       | Level      | Waits for |
| ---- | ----------------------------------- | ---- | --------- | ---------- | --------- |
| R1   | Refactor standards                  | S    | you       | —          | D1        |
| M1   | The map version follows the release | M    | coder     | high       | D1        |
| V1   | Host against guest                  | M    | coder     | high       | D1        |
| V2   | The page as a view                  | L    | architect | extra high | V1        |
| V3   | Features name the interface         | M    | coder     | medium     | V2        |

#### R1 · Refactor standards

_Needs you. Not in this go._

- You want no limit on file size, but sensible standards, set after the refactor.
- The lead reminds you when all is done.

Owns: Nothing yet.

Done when: You set them.

#### M1 · The map version follows the release

_Not in this go._

- Your decision: the map version is the release version. A preview gets the release version and its PR number, like `0.7.0-pr-123`.
- It changes map links and level files. So it is a feature of its own, not part of the refactor.

Owns: `map/link.ts`, the level header

Done when: Two map PRs no longer clash on one number.

#### V1 · Host against guest

_Not in this go._

- Scenes that compare what a guest's page shows with what the host knows, with a small margin.
- Needed first: the next part changes the page on purpose.

Owns: `src/scenes/guest/` (new)

Done when: The margin is known for each scene.

#### V2 · The page as a view

_Needs you. Not in this go. High risk._

- One interface, two versions: the host's rules, and a page that sends. `Mirror` no longer extends `Town`.
- The thin methods go. `town.ts` comes to about 500 lines.
- It is step zero for Rust.

Owns: `play/town.ts`, `room/mirror.ts`

Done when: No `override` is left in `mirror.ts`. You see no difference.

#### V3 · Features name the interface

_Not in this go._

- Features import the interface, not the class.
- The last circle, around `Town`, goes.

Owns: The import lines of the features

Done when: The guard says zero circles, with types too.

## The levels

Every part that an agent does has a level: Opus 5.6 at extra high, high or medium. Parts for you or the lead have none. The counts include the parts of stage 9; without them they are 18, 75 and 21.

| Level      | Parts |
| ---------- | ----- |
| Extra high | 19    |
| High       | 77    |
| Medium     | 22    |
| None       | 12    |

The part ids of each level:

- **Extra high:** L1, L2, U0, K1, K2, K3, K4, K5, X0, N1, N4, N6, S5, F1a, F5, F7, X13, X32, V2
- **High:** L3a, L3b, L3c, L3d, L4, L5, L6, L7, G1, C3, C4a, C8, U9, K0, G3, H1, H2, H3, H4, H5, H6, H7, H8, H9, H10, H11, N2, N3, S1, S2, S3, S4, S6, S7, F1b, F2, F3, F4, F6, F8, X01, X02, X03, X04, X05, X06, X07, X08, X09, X10, X11, X12, X14, X15, X16, X17, X18, X19, X20, X21, X22, X23, X24, X25, X26, X27, X28, X29, X30, X31, X33, X34, X7, Q6, Q9, M1, V1
- **Medium:** L0, L8, C2, C1, C4b, C6, U2, U3, U4, U5, U6, U10, U7, U8, U1, Q1, Q2, Q3, Q4, Q5, Q7, V3
- **None:** A1, A2, A3, G2, C5, L9, W1, P1, C7, P2, D1, R1

## The rules of the road

1. **One owner per hub file.** Other agents write the new files. The owner makes the edits in the hub itself, one after the other.
2. **No change in behaviour.** The lock must say "the same". The lead may accept a tiny change that nobody can notice, and lists it. Your word. Accepted so far:
   - Part S4 (PR 308), 2026-12-31: the build now reads `designer.css`, because it has `@import` lines, and adds a fallback to one rule, the rim of the police lights (`.cod-lights svg[data-on]`). A browser without `color-mix` (older than Chrome 111, Safari 16.2 or Firefox 113) kept the grey rim before and now gets a rim in the colour of the light. All others show the same. It is the only difference in the built CSS of the whole site.
   - Part U5 (PR 298), 2026-12-31: no change for a player, but one edit that is no pure move: the seed of a Random world is made by `seedFrom`, with the dice as a required argument. The seeds are pinned by a test.
   - Part K1 (PR 327), 2026-12-31: one step of the host takes about 1.5% longer, measured on the PC against the baseline of part L8, where the limit is 5%. It is the price of walking the lists. It is paid once: a feature that moves behind them adds nothing that can be measured. No rule changed.
   - Part F5 (PR 438), 2027-01-01: `spotOf` and `teleport` ask only the kind of place that an id begins like, and not every kind in turn. So the cheat no longer makes a player forget where they left a boat that is gone (`ownBoat`). The small map asks the same every 90 ms, so it is forgotten anyway.
   - Part F6 (PRs 456, 464 and 467), 2027-01-01: a notice no longer draws the whole board again, so the line of the hit list can be half a second late. The big map asks once for a picture what it asked twice. With the chat open, the jobs of the day are not worked out.
   - Part N4 (PR 517), 2027-01-01: after a night a guest's page empties two of its own lists, `had` and `doubts`, at another place in the row. Nobody asks for them in between, and a test holds that.
   - Part F4 (PR 519), 2027-01-01: the kinds of police rest in the order of their list. Each only touches its own, and only the cars throw dice. A step of the host takes about 3 microseconds more.
   - Parts S7 and F7, 2027-01-01: a picture takes 3 to 7 microseconds more, and somebody with a weapon up to 90 nanoseconds more, which is 0 to 3% of what they take.
3. **Moves, not rewrites.** A cut moves code. It does not make it nicer on the way. Moves are done by codemods: they read the code as a tree, and each one is in its PR. The formatter may run on the files a PR changed, as a commit of its own. Your word, for this refactor only.
4. **The town keeps a thin method.** A guest's page replaces 103 methods of the town. What moves out leaves a method with the same name behind.
5. **Lists are written by hand, in today's order.** Nothing adds itself when a file loads. Lists that travel as numbers only grow at the end.
6. **One part, one PR.** The branch name says it is a refactor. The lock runs on it, whatever files it changes. A PR runs the tests that import what it changed, directly or through other files, and all tests run after the merge (part C8, decisions 36 and 38).
7. **The lead merges.** When the checks are green, the lock says the same, and the reviewer agrees: GPT Sol on medium, or Opus 5.6 on medium when GPT Sol is not there (decision 39). The lead may undo its own merges. A PR that moves or renames code is merged alone, on a green `develop`: four at once turned it red on types, though each was green by itself. PRs with only tests may go together.
8. **An old bug stays.** It is fixed only if it blocks the work. Otherwise it becomes an issue on GitHub. Your word.
9. **Two previews, and nothing waits for them.** A problem you find gets a follow-up PR.
10. **Tests run on CI.** On the PC only the test files of what changed, with 2 workers, on about 4 cores.
11. **Two machines, two halves.** `pop-os`: the rules (`play/`). `ubuntu-devbox`: the network and the screen, and the lead thread. Every part that an agent does has its own top level thread, one per agent, named `COD Refactor: <part id> <name>`. At most 4 of those run at a time on `ubuntu-devbox`, and at most 2 on `pop-os`, which is unstable since 2026-12-31 (decision 40): what is made there counts only when CI or the other machine repeated it. The one more of decision 37 ended with part C8. The lead keeps the page and its `status.json` up to date after every step, with the link of each thread (decision 33).
12. **You hear from the lead three times.** For each preview, and when it is done. And with a small question that the lead could not answer itself, when it fits.

## The checklist

Every thread that works on a part follows these 16 steps, from top to bottom. It works alone. **→ lead** marks the moments it talks to the lead: five fixed ones (steps 1, 8, 10, 13 and 15), and step 3 only when a part it waits for is not done.

1. **Start.** Tell the lead which part you take. **→ lead**
2. Read your part on the board, the page for agents, and the decisions.
3. Check that every part you wait for is done. If not: tell the lead, and stop. **→ lead**
4. Start from the newest develop, in your own worktree. The branch name has `refactor` in it.
5. **Build.** Find what guards your files: which scenes and pins. None? Add one first. A scene that is there already may not start using something the door of the base lacks: first a PR with only the new function in the door, and after its merge the scene uses it. A PR that moves code does not change a scene; when it must, it says why.
6. Change only what your part owns. An edit in a hub file goes to the owner of that file. Two lines are always yours: your own lines in the guard's `structure.json`, and, when you move state to another object, your one line in `MOVED` in `src/scenes/shape.ts`. A line in `UNORDERED` there is yours too. A line in `WITHOUT`, for a new cache, needs the lead's OK first: nothing guards what is left out.
7. Move code with a codemod. Do not retype. Do not tidy on the way. Run the formatter only on the files you changed, as a commit of its own.
8. A question comes up: write it down with your own answer, the one that changes least. Send both to the lead, and go on with your answer. Never ask the owner. Never wait. **→ lead**
9. On the PC run only: types, lint, and the test files of what you touched.
10. **Prove.** Open the PR. Say what moved from where to where. No preview. Tell the lead: it starts the review. **→ lead**
11. CI is green: the tests, the guard, the lock says "the same", the pictures are the same.
12. GPT Sol on medium reviews the PR. If GPT Sol is not available: Opus 5.6 on medium.
13. Fix what CI and the review found. Back to step 11. Three rounds at most, then hand it to the lead. **→ lead**
14. **Finish.** The lead merges. The long evening and the bots run on develop. Red means the lead undoes the merge.
15. Send the lead one short report: what moved, any tiny change you accepted, bugs you found (as GitHub issues), questions still open. **→ lead**
16. Clean up your worktree. The lead ticks the board.

### What the lead does with a question

The decision log. Nothing waits for it.

- It writes the question in the questions file of the refactor.
- It tries to answer it itself, from the decisions and the plan. Most can be.
- It cannot, and the question is small: it asks you in the question window, when it fits. Not at night. The work goes on with the agent's own answer.
- Your answer is another one: a follow-up PR, at the end or when it fits.
- A question that touches everything is asked before the start. If one still turns up, the work goes on with the agent's own answer, as for every question (decision 30).

### When an agent is stuck on the work itself

- The lock shows a difference it cannot remove in two tries: it stops this part, names the second and the field, hands it to the lead, and takes the next part.
- CI is red three times for the same reason: the same.

### Who does what

- **The changes:** Opus 5.6. Each part has its level on the board.
- **Extra high:** 18 parts where thinking decides: contracts, the pilot, the lock, the network parts, the frame, writing the codemods.
- **High:** 74 parts where a codemod and the lock decide: hub cuts, feature folders, families.
- **Medium:** 21 parts: measuring, small moves, quiet files, running a codemod.
- **The review:** GPT Sol on medium. Opus 5.6 on medium stands in.
- **The lead:** This thread. It merges, keeps the board and the decision log, and talks to you.

## CI: the budget

- **On the day of go a PR waited 9 to 11 minutes.** Two jobs set that: the shared check job, and the slowest of the three test machines there were then.
- **One file takes 358 seconds:** `map.test.ts`. It was 434 a day before. Its machine cannot be faster than that.
- **Even parts are not enough.** With perfect parts the tests still take 6.4 to 9.4 minutes (eight runs).
- **Honest:** under 5 is not in reach with three machines and all tests on every PR, and about 6 was not either: ten runs after stage 1 gave 10 min 22 in the middle. So a fourth machine comes (part C6, decision 35), and then a PR runs only the tests that import what it changed (part C8, decisions 36 and 38). Both are your choices.

| Minutes                          | Today, measured | After stage 1           |
| -------------------------------- | --------------- | ----------------------- |
| The shared check job             | 5.7 to 9.5      | about 2.5 est.          |
| The tests, slowest of 3 machines | 7.7 to 10.9     | about 6, bad day 7 est. |
| The lock: PR against develop     | does not exist  | 2 to 3 est.             |
| **A PR waits**                   | 8.8 to 10.9     | about 6, bad day 7 est. |

### How

- **C1:** New times, so the three machines end together. Gain: about 1 minute on the slowest.
- **C2:** `map.test.ts` in seven files and `runtime.test.ts` in three, each city built once. Gain: the 434 second floor goes.
- **C3:** Test files share the about three maps most of them use. Gain: about a tenth less work est.
- **C4a:** The check job only checks what a PR can change. Gain: about 4 minutes on a PR for this game est.

- **Machines:** the account runs 20 jobs at once. One push of a refactor PR takes 7, and 8 with the fourth test machine. So CI tests two PRs at a time and a third waits in line: refactor PRs take no preview, and the lead merges in small batches.
- **The lock** must fit in 3 minutes. L0 measures that first: as first designed it would have taken about 19 minutes.

## Your part

- **Before go:** The release goes out. The other threads are settled. This PC gets more than read-only access to `ubuntu-devbox`. Done.
- **Go:** Given on 31 December 2026. The window is open. The thread `COD Refactor: UPDATES` lists every change of a status, and every part that is active (decision 34).
- **About day 10:** Play preview 1 for 15 minutes, with a guest: is anything plainly broken? The work goes on meanwhile.
- **About day 18:** Play the last preview.
- **After:** The lead says it is done and nothing is open. You start feature threads again. The lead reminds you of the refactor standards you want to set.

## Decided

The answers are in [`decisions.md`](decisions.md), with the same numbers.

## Risks

- **What can go wrong:** A move changes the game, and nobody sees it. **What guards against it:** The lock compares every PR with develop, second by second. Pins for bytes, saves and list order.
- **What can go wrong:** The lock is too slow, and every merge waits for it. **What guards against it:** L0 measures first. Scenes are short. The long evening runs after a merge, not on every PR.
- **What can go wrong:** The lists do not fit how the game really calls its features. **What guards against it:** One feature, boat races, goes through every list first (X0). Only then 34 follow.
- **What can go wrong:** Agents meet in a hub file after all. **What guards against it:** One owner per hub file, who makes the edits in it, one after the other.
- **What can go wrong:** A guest's page runs a rule it must not run. **What guards against it:** Thin methods stay on the town. The pilot pins who calls what. Scenes play with three pages.
- **What can go wrong:** Files load in another order after a move. **What guards against it:** One such case is known and goes first (U6). The guard forbids more.
- **What can go wrong:** CSS wins in another order. **What guards against it:** Slices go through one index file in today's order. Pictures from the real build, on desktop and phone.
- **What can go wrong:** The ground is painted in another order. **What guards against it:** One list for the passes (S5), one agent, the pin on the calls to the graphics card, and pictures before and after.
- **What can go wrong:** Something outside the game breaks: the map maker's page, the CLI, level files. **What guards against it:** One part checks all of them before the close (Q9).
- **What can go wrong:** CI queues, with 20 jobs for the whole account. **What guards against it:** The check job shrinks first (C4a). No previews for refactor PRs, small batches.
- **What can go wrong:** The numbers are off. **What guards against it:** Days and CI gains are estimates. C5 and C7 measure again.

## Left out on purpose

These change the game or the bytes, so they are not part of a refactor. You agreed. The numbers are from the code review.

- **An own share of bytes per network part**, and a version number that moves (5, 15).
- **An own roll per shop kind** (13). It would change every city.
- **Saving police, fires and oil** (30).
- **Errors that the page swallows** (16), and who is believed (34).
- **Speed** in the step and the HUD (22, 23), and one palette (24).
- **Renaming** `designer/` to `screen/`. Only the map maker moves out (Q6).
- **A limit on file size.** You want none. Standards come after the refactor.
- **Running only a feature's own tests** was left out at first: you wanted all tests on every PR. It came in on 2026-12-31 as part C8, when ten runs showed what that costs (decision 36).
- **The page as a view**, the new map version, and **Rust**: stage 9, each with its own go.

## How it was made

- **Measured again** on develop `51cea139`: files, lines, import circles, hub files per merged PR, and the CI times of six runs.
- **Read by five researchers:** the rules, the network, the screen, tests and CI, and families of similar things. I checked their main claims in the code.
- **Not run:** the tests, a build, a profiler. So every gain in time is an estimate, and says so.
- **Reviewed by Claude Opus on extra high:** the plan makes sense, with 14 fixes. All are in.
- **Reviewed by GPT Sol too.** It first hit a usage limit and finished later. Its verdict: not yet. The hubs were treated as work side by side, without an owner and without a proven contract. Nine findings: all are in.
- **A third review looked for questions.** 33 came out. You answered 2 at once, and then confirmed or changed the other 22 that were yours to decide.

### What the reviews and your answers changed

- **Found:** The lock would take about 19 minutes, not 3. **Now:** L0 measures first. Scenes of 5 to 15 seconds. The base is kept per commit. The long evening runs after a merge.
- **Found:** A base that is older than a new scene cannot play it. **Now:** The PR's scenes are played on both sides, each through its own door.
- **Found:** The lists were not proven before 34 features leaned on them. **Now:** A pilot: boat races go through every list, right after the contracts.
- **Found:** Hub files were shared work. **Now:** One owner per hub file. Eight cuts of `town.ts` by four agents, in a fixed order.
- **Found:** 13 files would stay in a circle. Two circles kept their importers. **Now:** A new part moves four constants (U10). U2 and U3 change the importers too.
- **Found:** Two contracts needed the same two files. **Now:** One small part goes first (K0).
- **Found:** The guard would have blocked the cuts themselves. **Now:** Only circles of values are red.
- **Found:** One list cannot hold today's order of the rules. **Now:** Two lists: the steps, and who steers a car.
- **Found:** A stored message misses what happens when a message is full. **Now:** Pins for a full message, shared flags, first numbers and a repeat.
- **Found:** The riskiest drawing cuts had no check. CSS was only checked as text. **Now:** A pin on the calls to the graphics card. Pictures from the real build.
- **Found:** `page.ts` had no owner. Nothing checked the CLI, level files and exports. **Now:** Two new parts (N6, Q9).
- **Found:** The CI numbers were too kind. **Now:** About 6 minutes, not 5.
- **Found:** You: features start again only when it is all done. **Now:** No window halfway. No fixes during the cuts. About 18 days.
- **Found:** You: no file limit, all tests on every PR, the page as a view later. **Now:** Three parts went out. Two reminders went in.

The code review this builds on: page `5ies6gns`.
