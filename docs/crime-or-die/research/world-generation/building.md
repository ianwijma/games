# Building the plan

For every thread that builds a task of [the plan](plan/steps.js). What each task does, when it is done and what can go wrong is on its card
there. Why, with all numbers: [the report](README.md). The live page is `2g7qta8n`.

**What the owner decided** is in [decisions.md](decisions.md): read it first. In short: each task has a thread of its own, at most 4 on PopOS and
4 on `ubuntu-devbox`, the lead merges, and a release is started by the owner only. The lead thread runs on `ubuntu-devbox`.

**Speed goes first, plus what the jungle needs** (decision 25): 4, 7e, 8, 9, 10 and 13. After that the owner works on the jungle. So build what
the next task needs, and leave looks and content to the owner. **Paused:** 7d (`t3/world-gen-7d-maps`), 11 (PRs 781, 786 and 787) and the rest
of 12 (`second-city.md` on `t3/world-gen-12c-second-city`).

## Questions and decisions

Use the skill `decision-log`, with these two files: [open-questions.md](open-questions.md) and [decisions.md](decisions.md). Only the lead writes in
them and asks the owner, so two threads never clash there.

1. **Before you build,** collect every question of your task in one go. Search the decisions of this plan and those of the game
   ([decisions.md](../../decisions.md), [decisions-2.md](../../decisions-2.md)) for an answer.
2. Answer what you can. Of each you have a proposal, and one line that says why.
3. Send them to the lead as one list, and go on with your own proposal. The lead asks the owner, and tells you when an answer is another one.
4. **How something is stored is always a question,** and there you do wait: a save, a level file, the database in the browser. Say what
   changes, whether it fits, and what happens to what people have today. Until the answer is there you build the rest.

## The rules

1. **The city of today stays the same, to the last byte.** Same map codes, same links, same saves. The pins in `map/map.json` do not change.
2. **Any order gives the same land.** A piece follows from the seed and its place alone, never from what was made before it.
3. **What is not ready is off in a release.** Put it behind a test tool, as the cheats are: `scripts/check-test-tools.mjs` proves that a
   release does not have it.
4. **Small pull requests.** A big task is several of them, and each leaves the game working. Drawing, network and rules apart where you can.
5. **Only the files of your task.** Somebody else has the file? Tell the lead, and go on with the rest.
6. **You never ask the owner yourself.** Your questions go to the lead: see above. With a new one on the way you do the same, and you go on
   with the answer that is easiest to take back.
7. **Files change with `Read`, `Edit` and `Write` only,** never with a script or the shell. That counts for your subagents too. Number 13 is
   the exception.
8. **Never:** a release, a `v*` tag, the infrastructure, the `preview` label, or anything of a player in this repository. It is public.

## The machines

- **One heavy run at a time,** also for your reviewers: at most 2 workers (`--maxWorkers=2`), and two scenes side by side.
- **Plant a mistake to see whether a test finds it?** Then with a limit on the memory and without the cache of vitest, or the result is wrong:
  `systemd-run --user --scope -q -p MemoryMax=8G -p MemorySwapMax=0 timeout -k 5 300 <command>`, with `--fsModuleCache=false`. Play the whole
  test file. Exit code 137 means that the mistake was seen, 124 (too late) means nothing.
- **Look at the exit code,** never only at what `grep` or `tail` shows. Types need `NODE_OPTIONS=--max-old-space-size=4096`.
- **PopOS crashed programs at random on 2026-12-31.** So use Node 24 there. A run that dies or prints nothing counts as nothing: do it again.
  What decides is CI. Its disk is almost full: clean up as you go.
- **`ubuntu-devbox`:** copies and try-outs go in a new folder below `/workspace/build-cache/ian/`, never in `/tmp`, because that is memory. A
  browser draws there with swiftshader only. For numbers of the real graphics card, ask the lead for a run on PopOS.
- **Push after every step that works.** A machine can go down.

## The checklist

1. Read your card, the report, the decisions, `games/crime-or-die/AGENTS.md` and `docs/testing.md`. Load the skill `decision-log`.
2. Check that everything your task waits for is merged. If not: tell the lead, and stop. Then send the lead your questions.
3. Start from the newest `origin/develop`. When nothing may change for who plays, put `refactor` in the name of your branch: then the lock and
   the pictures are red for any difference. That is so for 1, 2, 5, 6 and 13.
4. Look for what guards your files: pins, scenes, tests. Nothing there? Add a test first.
5. Build. Measure before and after in turns, on the same machine, and a phone as a slowed-down browser. Say which is which.
6. On your machine run only types, lint, `npm run check` and the test files of what you touched, with 2 workers. Keep a heavy job to 4 cores
   with `taskset`. All tests run on CI.
7. Changed something of `map/`? Then also `scripts/refactor/same-cities.mjs` against the base.
8. Open the pull request: what it does, the numbers, and what you did not test. Link it to your thread.
9. Let GPT Sol on medium review it, as a delegate (`gpt-6.2-sol`, `reasoningEffort: medium`). Not available, or still "starting"
   after two minutes? Cancel it, and take Fable on medium, as a delegate or with your own `Agent` tool. Give it the card, the rules above and
   the diff. Fix what is right, and say why when something is not. Three rounds at most.
10. CI is green and the review agrees: tell the lead. Give the link, the head SHA, the numbers, and what the reviewer said. **The lead
    merges.**
    **Look in the log of "the same as its base" too,** when your branch has no `refactor` in its name: a difference is only a warning there, and
    after the merge it turns "The long evening" red on develop. A new field that is empty: let the fingerprint leave it out as long as it is
    empty, in `src/scenes/shape.ts`, with the reason.
11. Not finished yet? Take the next part, from the newest `develop`.
12. Finished: write down what the next task has to know, in the page of the game where somebody would look for it. Then send the lead one
    short report: what is there now, before and after in numbers, questions with your answers, and bugs you found as GitHub issues.
13. Delete `node_modules` and build output in your worktree.

**Stuck?** Red three times for the same reason, or a difference that you cannot take away in two tries: stop that part, and tell the lead
which one and what you tried.

## Handed over

What a finished task leaves for the next ones.

- **From 1, for 5, 7 and 12:** `map/work.test.ts` counts the work of the map maker in steps, and goes red when a file does over a quarter
  more. Worth it? Then store the numbers again, and say so in the pull request. The top of that file says how. "Keep it quick" in
  [map-generator.md](../../map-generator.md) says what to use for which question.
- **From 1, for 12:** something new that bends the map has to be in `mostBent` of `map/terrain.ts` too, or hills lose their edge.
- **From 2, for all:** `helper.ask(job, hears, fails)` in `room/helper.ts` gives back what drops the job. Another kind of work is a type in
  `Job`, one in `Answer` and a line in `does`, in `room/cityworker.ts`. Long work asks `goesOn` after every piece.
- **From 2, for 3:** two small points about keeping a city are in the text of PR 751.
- **From M1, for 3:** `room/keptcity.ts` opens a saved world of this release from its kept file, by the map code in the save, on the owner's
  device. `BUILD` in `map/release.ts` is the exact name of this code, and null on your own machine. `page.open(city)` in `room/page.ts` and the
  job `open` of the helper are there for the page.
- **From M1, for 4:** a world of another release has no kept file to open. `readyCity` in `room/levels.ts` is where the owner's device gets a
  city that is there already.
- **From M1, for 7, 11 and 12:** a new map setting that is on by default needs a line in `LATER` of `map/link.ts`, with the last release that
  does not have it. Comes a release out before the merge, then that line goes up. Nothing guards that.
- **From 2, for 4:** the small map in the lobby waits while the map maker lies over it, and the city is made again after "Use this map". That is
  time to win.
- **From 5, for 4:** the lists for the graphics card are not made in the lobby. They would hold 30 MB on a phone for a game that may never
  start. Look at it again when it is clear what the lobby keeps.
- **From 5, for 3 and 4:** a city from a file goes the same way as a made one. Ask the helper `{ open, with: "lists" }`: first the level comes,
  and then what goes along with each step of `stepsOf(city)`. `harboursOf(city)` gives the harbours as plain data.
- **For who merges:** "The long evening" on develop compares with the last commit that was fine. Is a difference meant, then first prove that
  nothing else differs, and run that workflow by hand with `accept`.
- **From 2, for 5 and 12:** jobs go in the order in which they were asked. So a small piece waits for a whole city.
- **From 2, for 7 and 8:** `plays` sends the worker away on a phone. That is the one place to change when land is made while you play.
  `Helper` is a class, so there can be more than one.
- **From 6, for 5:** `makeMesh` has a last argument `from`, and `Packer.from` says from where a list counts. The city stays at `HOME`.
- **From 6, for who joins a land by hand, such as 11:** lands belong to one city object, and `addCity` of the view makes a new one. So take
  `view.city` on a page, and `LiveCity.city` on the host. The jungle does that by itself.
- **From 10, for 11:** the plan of the jungle is made in bites on the host, with a `yield` in a few loops of `map/jungle/coast.ts` and `rivers.ts`.
  PR 786 moves those files to `map/landform/`: carry the `yield`s over. A test says when the two ways do not give the same plan.
- **From 10, for 7d:** in the jungle the big map is all sea, with your own arrow and your friends at its edge. So the lands on the map are what
  somebody in the jungle misses most.
- **From 8, for 7d:** the lands have a helper of their own, `landHelper` in `room/helper.ts`. The branch of 7d still uses `helper.lands`, which is
  gone: change that in `room/Board.tsx`, its test and `maker/studio.tsx`.
- **From 7, for 9 and 11:** `LIES.dense.most` in `play/ground.ts` is the speed in dense forest. Plants come from cells in
  `map/jungle/planting.ts`. `map/jungle/coast.ts` and `net.ts` make a coast of any shape, with a fixed size that has to come from the land.
- **From 6, for 7, 11 and 12:** [lands.md](../../lands.md) has what a land is, what is not there yet, and what to measure for a big land and a
  second city.
- **From 6, for 11:** middles lie on a grid of 840 m, so squares are 16.8 km times 2, 4, 8 and so on. `Shelter` files all shores of a land at
  once, and `Lands.at` asks one land after the other: measure both for a coast of 400 km.
- **From 6, for 12:** every step still goes through lists of the whole city, also when everybody is on another land. The rules know one city.
- **From 12, parts 1 and 2, for 11:** `GATE_RULES` in `map/towngate.ts` says where the gates of a town may be. `atField(gates)` in
  `map/fieldedge.ts` makes such a town. Leave the bends of its roads at 90 m: at 250 the map folds.
- **From 12, parts 1 and 2, for the rest of 12:** "A town in the middle of a land" in [map-generator.md](../../map-generator.md). Traffic does not
  use the last 45 to 70 m to a gate yet, and a corner of that asphalt can lie up to 9 m outside the line. A river needs two gates and a
  `routesFor` from gate to gate, a railway two gates with their depth. `hasSea` in `map/places.ts` is true with a sea at any one point: look at
  that for a town with a river, or half at a sea.
- **From 11, for 12:** `map/wild/types.ts` has what the plan of a land gives a town: its place, width, seed and gates, and the roads and rails
  that end on those gates. A gate can be a road, a river or a railway.
- **From 5, for who draws a city:** what is left of the first picture is in "into the game", with the time and the file of each.

## Who has which files

- **M1:** done. A world of another release opens in the city of this release, with a warning: decisions 9 to 11.
- **1:** done. `traffic/works.ts` is with 5 now.
- **2:** done. `room/helper.ts` owns the worker.
- **3, and then 4:** `room/levels.ts`, `room/keptcity.ts`, and how `room/game.ts` gets its city. A few lines in `room/cityworker.ts`, and for 4
  `room/worldmap.tsx` and `room/Board.tsx`.
- **5:** done.
- **6:** done. What a land is, and who draws it: [lands.md](../../lands.md).
- **7, the jungle:** done. **7d and 7e:** `draw/squares.ts`, `draw/bigmap.ts`, `draw/minimap.ts`, `draw/tiles.ts`, `maker/` and `map/generate.ts`.
- **8:** `room/helper.ts`, `draw/landhelp.ts` and `draw/viewlands.ts`.
- **9:** `room/city.ts`, the area messages in `room/game.ts`, `room/saved.ts` and `room/wire/`.
- **11:** `map/wild/`, `map/lands.ts`, `map/jungle/`, `map/towngate.ts` and `play/sea.ts`.
- **12:** parts 1 and 2 are done. The rest meets nearly everybody, so the lead arranges the order from its plan. The test before it stays in the
  branch `t3/world-gen-12-field-test`, and is never merged.
