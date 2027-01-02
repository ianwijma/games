# Moving code in Crime or Die, and seeing that nothing changed

The refactor of this game is done. What is left here is for the next change: programs that move or cut code and prove it, and programs that
compare two versions of the game.

| You want to                                                | Take                                        |
| ---------------------------------------------------------- | ------------------------------------------- |
| Move files, or some of their code, to another file         | A plan of your own: copy `feature-fire.mjs` |
| Cut a section out of a big class                           | `part-out.mjs`                              |
| Cut a big test file                                        | `cut-by-subject.mjs`                        |
| See which lines no test guards                             | `plant.mjs`                                 |
| Compare two versions of the game                           | One of the nine `same-*.mjs`                |
| See how fast full shops and a full street are, old and new | `full-shop.mjs`, `full-street.mjs`          |
| Load each file of `map/` alone                             | `map-alone.mjs`                             |
| Take lists apart the fast way                              | `lists-by-number.mjs`                       |

Each reads the code as a tree with TypeScript, and says at its top how it works. How a plan is written is at the top of `shared/plan.mjs`.

**A program for one single move goes away when the move is in,** with its test. Git keeps it: those that were here until the
end of the refactor are in `81f9eb061`, such as `git show 81f9eb061:scripts/refactor/feature-races.mjs`. Who has to take a `switch` apart finds an example in
`hear-table.mjs`, in `677a6e90` (#411).

## Move an action to the folder of its feature

**`same-actions.mjs`** plays the scenes on both sides, and compares after every step what
each player can do, and every question that the list asks for that: in its order, and as often as it is asked.

```sh
NODE_OPTIONS=--max-old-space-size=5000 node --max-semi-space-size=64 scripts/refactor/same-actions.mjs --base <the base> water/race road/bags
```

- `<the base>` is another checkout with its own install. Name the scenes that are about the feature: five of them take two to three
  minutes, for both sides together. `--long` takes the bots and the evening.
- It begins with "The same:", or it prints the first look that is not, on both sides.

## Move a mark of the maps to the folder of its feature

**`same-marks.mjs`** has the small and the big map open for every player while the scenes
play, and compares every mark: its place, colour, name and order, and what each map asked for it. How to run it is the same as above.

```sh
node --max-semi-space-size=64 scripts/refactor/same-marks.mjs --base <the base> water/race law/
```

- **In `draw/mapmarks.ts` only the import changes.** Its lines in `SMALL` and `BIG` stay where they are.
- It does not compare how often a map asks for something within one picture, only what.

## Move an app or a part of the screen of a room to the folder of its feature

**`same-screens.mjs`:** every player of a scene has the whole `Board` on a page without a
browser. It compares the HTML: in nine moments of a round, with every app open, and with the talk about a job and the report over it.

```sh
node --max-semi-space-size=64 scripts/refactor/same-screens.mjs --base <the base> road/crash      # --tools: with the cheats
```

- **In the lists only the import changes,** and an app goes from `room/apps/<name>.tsx` to `features/<feature>/app.tsx`.
- **It does not see** the maps, the feedback form, the order of the style sheets (the guard does), and what a button does: that is in
  `room/board.test.tsx`.

## Cut a style sheet, or load it at another place

The guard says that the order of the sheets is another one. Whether anybody can see it, two programs say. **Which one:**

- **`same-sheets.mjs` while you work,** for a sheet of the lines, the messages or the phone in a room. It draws single screens, also some that hardly
  ever come up, such as a job that failed. It needs no build and no checkout, and takes half a minute.
- **`same-styles.mjs` before the pull request,** and for every other sheet, the map maker too. It walks through the real pages, with the sheets as the
  build loads them.

### `same-sheets.mjs`

It takes all sheets of both sides in the order of `structure.json`, draws the
lines, messages and screens of a room in a browser without a screen, and compares the style of every element as the browser worked it out.

```sh
node scripts/refactor/same-sheets.mjs --base <commit>
node scripts/refactor/same-sheets.mjs --base <commit> --swap room/line.css,features/jobs/hud.css    # does it still find a mistake?
node scripts/refactor/same-sheets.mjs --base <commit> --of features/day/hud-night.css               # was my sheet on the screen at all?
```

- **It only sees what is in `SCENES`,** and that is all with a line at the top, the phone with the jobs or the day on it, the talk about a job, and
  the morning, the report and the end of a run for three who play. Yours is another screen? Add it there.
- **Take it out of its list:** `partOf("report")`, `appOf("today")`, or a line of `LINES`. Then your scene still works once the file has moved. What
  only comes up after a while is hidden in the HTML: name the scene in `LATER`, and it is drawn once more with all of that.
- It names every rule of a new sheet that met nothing, and with `--of` also those of a sheet that was there already. Each of those needs a scene, or
  a reason, such as a mouse that is over a button.
- Is the browser of Playwright not there? `--chrome <path>` takes another one.

### `same-styles.mjs`

It opens two finished builds in a browser, goes through the page of the map maker
with every casino game, a round in a room with a job in it, and the casino of a room with a controller. It compares the computed style of every element at
every stop, with its words: at four widths and on a phone, and twice more with everything lit up as if a mouse were on it, without and with a controller.

```sh
node scripts/refactor/same-styles.mjs --build --base <the base> --out <a folder>   # 20 minutes. Behind it: maker, room, player, table or pictures
```

- **Only the built site shows this.** In part Q6 every rule was right in the source and a room looked different. The two pages loaded their sheets in another
  order, and then the bundler joined them in one file for both. Later they agreed, and two sheets of a room stood between shared ones: those were joined,
  and the two came behind all of them. The guard is red for both, and this sees what else can happen there.
- **To add a stop,** go there as somebody who plays does, in the walk that comes closest: with the cheats on the phone, and with what the page itself
  can do, as `window.codRoom.world`. Wait for an element of yours with `eye.until`, that only knows plain CSS, let a second pass with `eye.run(1)`, and say
  `sees(eye, "round, the night")`. `aNight` is an example: the quota, the night, the report and the next morning. Whoever plays in there is alone. What
  needs a friend goes in `same-sheets.mjs`.
- **Play the new stop old against old first,** and only then move a sheet.
- `--build` builds both sides. Without it each has to have a build already, as `.github/workflows/crime-or-die-pictures.yml` makes it.
- It ends with "The same: every element, in every look", or says which element got which value. It also says how much CSS a player loads.
- **A rule for something that no stop has on the screen is not proven by this.** It says which classes of the map maker those are. What is drawn on a
  canvas is for the pictures.

## Change code of the map

**`same-cities.mjs`.** The code of a city does not eat everything, so a change that should change nothing is not proven by `map.test.ts`
alone. This makes 141 cities on both sides and compares every field, also of the whole city with what `map/quays.ts` adds to it afterwards.
How nine big files were cut: #533, #534, #536, #549 and #550.

```sh
node scripts/refactor/same-cities.mjs --base <the base>            # 5 minutes. Has to end with "The same:"
node scripts/refactor/same-cities.mjs --misses lots                # which lines of that file and its folder does none of those cities run?
taskset -c 3 node scripts/refactor/same-cities.mjs --base <the base> --time 8
```

- `<the base>` is another checkout with its own install.
- **Take all presets for a change in `map/lots/`, never the default city alone:** of ten mistakes planted there that one saw three.
- **A line that no city comes by is not proven by this.** What `--misses` says goes in the text of the pull request.
- `--bites` plants mistakes in fields that the code does not eat, one at a time. When you change what is compared, run it again.

## Take lists apart the fast way

**`lists-by-number.mjs`.** `const [dx, dy] = [a, b]` makes a list, and the browser walks through it step by step. That is slow until it has
made quick code of it, and so the first city of a player is slow. This program writes two lines in its place. It has a list of the files where
that counts, `HOT`, and why those.

```sh
node scripts/refactor/lists-by-number.mjs            # rewrites the files of its list
node scripts/refactor/lists-by-number.mjs --check    # red when somebody took a list apart there. In `npm run check`
```

- **Only in those files.** Everywhere else the short way is fine, and easier to read.
- **Loops stay:** `for (const [a, b] of list)`. By number each needs a cast, for 4 to 5% (measured on 2027-01-02).
- It leaves what it is not sure of. `--left` says what, and why.
- **A call in the middle can change what comes after it.** So it looks whether one place needs what was put in another, and then a name waits.
  Its test plays 250 little programs by dice, before and after. `DICE=42` in front of it gives other ones: do that when you change it.

**A branch from before the run,** that changes some of those files. Merged as it is, every line that both changed is a conflict. So run the
program on the branch too, and tell git that the run is in:

```sh
git merge <the commit before the run>
git checkout <the run> -- scripts/refactor/lists-by-number.mjs
node scripts/refactor/lists-by-number.mjs && git commit -am "refactor(crime-or-die): lists by number, here too"
git merge -s ours <the run>      # takes nothing of it: your files have that already
git merge origin/develop         # as always
```

The run is a commit with nothing else in it, and that is why this is safe.

## Move a part of the message to the folder of its feature

**`same-bytes.mjs`** plays the scenes once, on the code of now, and gives everything that
goes between a page and the owner's device to two whole wires: that of now, and that of another commit. It compares what each of them packs and
reads: messages, also when not everything fits, what a page says, also damaged, and where everybody is.

```sh
node --max-semi-space-size=64 scripts/refactor/same-bytes.mjs --base origin/develop water/ road/      # --long: the bots and the evening
```

- `--base` is a commit, and no checkout. It begins with the files that it took for each side: **look whether yours is among them.** One that
  is not under `OWN` at its top is compared with itself, and that is always the same.
- It ends with "The same: every byte", and says before that in how many messages each part was. So look whether yours was there at all.
- **See for yourself that it still finds a mistake,** with `--plant`: how, stands at its top.
- **It does not see** who fills a message in and who takes it in, so not `near` and `hear` of a part. The scenes do.

## Change the police, the helicopter or the army

**`same-police.mjs`** plays made-up evenings in a real town on both sides, at every
strength and every heat with one to four players, and compares after every look of the police: all that they know, every car, boat and
officer, everybody on the street, their dice, and what they asked the town. At its end it says how often each thing was there, so look
whether yours was.

```sh
node --max-semi-space-size=64 scripts/refactor/same-police.mjs --base <the base>                 # all of it
node --max-semi-space-size=64 scripts/refactor/same-police.mjs --base <the base> --at bridge     # or street, shop, station
taskset -c 9 node --max-semi-space-size=64 scripts/refactor/same-police.mjs --base <the base> --speed
```

- **At a bridge everybody is out at once** right before the police go off: a closed bridge, two on foot, a car with somebody in the back, a
  boat and the helicopter. So it sees what `rest` leaves behind.
- **See for yourself that it still finds a mistake.** In the checkout of the base, let two lines of `sends` or two turns of a look change
  places, and play again: it has to say `NOT THE SAME`, with the evening and the look. Then put the base back with `git checkout`.
- **It does not see a page,** nor what is drawn and heard.

## Cut a big test file

**`cut-by-subject.mjs`** puts the tests of one file into more files, word for word, with what each of them uses. What more than one uses goes
to a shared file. You give it a list: what the words in it mean is at the top of the program. An example:
`git show 81f9eb061:scripts/refactor/cuts/q7-1.mjs`.

```sh
node scripts/refactor/cut-by-subject.mjs <your list>                     # the cut. A commit of its own
node_modules/.bin/biome check --write <the files that it names>          # a commit of its own
node scripts/refactor/cut-by-subject.mjs <your list> --verify <commit>   # against the commit before the cut
```

- **Name a test by the first words of its title,** or a row of them by the first and the last one: what somebody adds in between goes along.
  It stops when a title is not there exactly once, and when a test goes nowhere or to two files.
- **The proof** reads both sides, and takes only the list from the cut. Every test is there once, with the same titles above it and the same
  code. Every name in it stands for the same, as deep as it goes. What does something for the whole file is in every piece, in the same order.
  No comment is gone. Nothing else is there.
- **It only knows plain tests.** At a `for` with tests in it, or a function that makes one, it stops. Give the name of such a function under
  `tests` in the list.
- **Then ask Vitest, and not only this program:** `--played <a checkout of before, with its own install>` in the place of `--verify`. The names
  of all tests that it really plays, before and after, each as often.
- **A name at the top of a file can be left that no test there uses.** Run `npm run typecheck -w @games/crime-or-die` after
  each run, and take out what it names by hand.
- **Each piece makes its own city and town.** On CI that is 4 to 7 seconds for each, so cut such a file in as few as you can.
- **It does not see** whether a test leaned on one that is in another file now. Run each piece alone, and all of them in another order:
  `--sequence.shuffle.tests --sequence.seed=1`.

## Change who fights

**`same-fight.mjs`:** thirty who play shoot, throw, burn and hit each other in one street, with
people, cars and the helicopter around them. It compares both sides after every step: what each of them holds, aims at and sees, everybody on
the street, every car, what flies and what burns, and what the town was asked. At the end it counts how often each of those happened: what is not
in that list was not compared.

```sh
node --max-semi-space-size=64 scripts/refactor/same-fight.mjs --base <the base> --evenings 6
taskset -c 9 node scripts/refactor/same-fight.mjs --base <the base> --speed
```

- `<the base>` is another checkout with its own install.
- **It plays on the street alone:** no shop, no station and no page. For those there are the scenes, and the tests in `play/fight/`.
- One `--speed` can differ 1% from itself. So play it three times before you believe a small number.

## Cut a section out of the player

With `part-out.mjs`. It cut `play/world.ts`, `play/indoors.ts` and nine more like that. How it works is at its top. **The plans in the
`part-plans-*.mjs` are done:** they stay because the program and its test load them, and as examples. Yours is one more in there.

```sh
node --max-semi-space-size=64 scripts/refactor/plant.mjs play/world.ts <names> --scenes none --tests src/play/<file>   # what does nobody guard?
node scripts/refactor/part-out.mjs <plan> --writes       # who writes these names from outside, or replaces them?
node scripts/refactor/part-out.mjs <plan>                # the move. A commit of its own
npm run format                                           # a commit of its own
node scripts/refactor/part-out.mjs <plan> --verify <the commit before the move>
```

- **First plant, then move.** What `plant.mjs` lists as missed gets a scene or a test first, in a pull request of its own, or a reason
  why nobody can see it.
- **A plan for each section:** those of `World` in `part-plans-world.mjs`, those of `Indoors` in `part-plans-indoors.mjs`. Functions
  can come out of any class: part S3 has those of `CityView` in `draw/view.ts` in `part-plans-view.mjs`.
- **The town, for parts H1 to H8:** `section({ … })` in `part-plans-town.mjs` makes a plan of the names that move. They become functions
  that get the `town`, each name keeps its line in the class, and what moved goes on calling `town.crush()`. So a guest's page, that
  replaces a hundred of those, never runs a rule of the host. State stays a field of `Town`. Only what nobody outside of its section
  calls is `hidden`, and has no line. For example:

  ```js
  "town-boats": section({
    ...{ to: "play/town/boats.ts", about: "/** … */", head: "  // --- Boats: see `town/boats.ts` ---" },
    names: ["berth", "docks", "berthAt", "drifts", "sails"], // In the order of the class.
    outside: ["TOWERS", "SOFT", "OVER", "Spot"], // The constants and types that go along, in the order of the file.
    named: { drifts: "driftsOff" }, // `town.ts` imports a `drifts` already. The new name has to be free too: `docksOf` is not.
    takes: { berthAt: ["marina", "x", "y"] }, // It takes its first one apart, so the line in the class gets a name for it.
  }),
  ```

  - `shared` stays in the class: it is a getter with a setter. So does `isCarOf`, that takes any number.
  - A private method that keeps its line is not private any more, such as `dice`. The proof says which, and so does the pull request.
    Nobody calls one from outside: one more `town.dice()` shifts the row of dice for all.
- **The people and the cars, for part Q3:** `part-plans-traffic.mjs`. What runs for each of them in every step stays in the class. How long
  one second of a full city takes, of an old and a new version: `full-street.mjs`, at its top is how.
- **What stands in the city, for part Q5:** `part-plans-nearby.mjs`, with two sections of `Stands`. A constant that the class and what moved
  both need goes to a small file first, with the move of `shared/`: otherwise the two files take values from each other.
- **A shop with its people, for part X22:** `part-plans-shops.mjs`, with six sections of `Inside`. `shops/` is in no circle of types, so they
  get a `ThisShop`, as the pieces of a page get a `ThisPage`. How long the people in a full mall, station and hospital take, of an old and a
  new version: `full-shop.mjs`.
- **A guest's page, for part N3:** `part-plans-mirror.mjs`. `room/mirror.ts` is in no circle of types, so what comes out of it may not know
  `Mirror`. With `host` in a plan the functions get another type, `ThisPage`, that says by name what they take. With `base` a part extends
  another class than `Part`. Whatever that type asks has to be visible in the class before the move.
- **What moved calls its own.** Who replaces `hurt` on a player, with `Object.assign`, `vi.spyOn` or a class on top, is passed by
  then. `through` in the plan keeps such a name on the player. **The move and the proof stop** when somebody in the game, its tests or
  `cli/` replaces, writes or reads a name in a way that would miss it, and say where. TypeScript tells them whose name it is. What it
  cannot tell, because of a cast, counts as that of a player, until `others` in the plan says why it is not. Also at a record that is
  about a player, such as `is({ nitro })` in the tests of the screen: no scene can see that one.
- **What the tool does not see yet:** who only reads a private name behind a cast, `(me as unknown as { broken: … }).broken`. Only that
  test is red then. So run the tests that name the section, also those of `scenes/`.
- **A reason in `others` is for one line of code:** `[name, file, the line as it stands there, why]`, with `"?"` for a line that says no
  name, and a number behind it when that line is there more than once. When the line changes or is gone, the tool stops. **Each goes in
  the text of the pull request, with its reason.** The proof prints them. Helpers of the tests that write on anything are in
  `part-others.mjs`. A plan of `World` or `Indoors` takes `...HELPERS, ...PLAYERS`, one of `CityView` only `...HELPERS`. The tool still
  stops at whoever gives such a helper a player with a name that moves.
- **The proof looks at the two files of the plan.** When anything else under `games/` or `packages/` changed since that commit, it stops.
  Name each with `--also <file>`: it prints `NOT LOOKED AT, read it by hand`, and somebody has to.
- **The move and the proof work out the types of the whole game,** with its tests. That takes most of their time, half a minute.
- **A field that is only read** (`{ reads: … }`): who writes it gets an error, also through a cast or `Object.assign`. Not with
  `Object.defineProperty` or a getter spy: those change the line that hands it on, and the part keeps its own value. The tool stops on
  both.
- **What does not move at all:** a member with a `this` of its own in it, `arguments`, `super`, a cast on something that moves, a first
  value that calls something while the part is made elsewhere, and more. The list is in `mayMove`, each with its reason.
- **The proof makes the move again** and compares. So change nothing by hand in the commit of the move or of the formatter.

And for `plant.mjs`:

- **Tests first: `--scenes none --tests <files>`,** paths from `games/crime-or-die`: `src/play/safety.test.ts`. All mistakes are in one
  copy, and Vitest starts three times. First each test says which of them make a difference in it. Then it plays once for each of those.
  Last, each that was red plays once more, right after a turn without one, and only what is red again counts. Take the tests that check
  these lines: a long one that only passes by costs much and sees nothing. It says before it begins how often they play, and about how
  long that takes.
- **To know what matters it works out the other answer too,** and that can ask something of a getter. A test that counts such questions is
  red then. So it plays once more without that, and has a turn for all that it comes by. It says which tests those are.
- **What it says:** `a test` is a mistake that a test sees, with which one, and `seen` one that a scene sees. `MISSED` is one that nobody
  sees, and behind it stands why. `in no test it matters`: no test comes there, or not where it says something else. `the same in 3 of the
  tests, where it does matter`: they come there, and do not look at what comes of it.
- **What no test saw is asked again in a process of its own,** because a file can remember an answer from the test before. That is one run
  of all these tests for each. `--fast` leaves it out, for while you still write them. The list in a pull request is from a run without.
- **Then scenes, for what no test saw:** `--scenes` with the few that are about the section. One process, about 3 GB, a minute before it
  begins, and 3 to 10 seconds for each mistake. With all scenes that is 4 to 5 minutes, and everything after it takes longer.
- **How to get everything seen:** short tests where each thing stands exactly where it just counts and just does not, with a spy on what
  the town would do. `play/bag.test.ts` and `play/digger.test.ts` of #409 are like that.
- **It checks itself.** Each test is green and each scene the same without a mistake first, last and after every 40. What a mistake leaves
  behind, what is red only once, or what breaks the process is asked again in a process of its own. What does not end, or breaks that
  one too, is seen, and says so. After each of those the tests have to be green again without a mistake. When they are not, it says
  `IT STOPPED`: all that it asked alone counts as missed, the scenes still play, and it ends with 1.
- **`--more edge,default,rounds,dropped,swapped`:** other kinds of mistakes, that part N1 found of use. They are off, because of many of
  them nobody can see: two lines that have nothing to do with each other may stand the other way round.
- **What it does not plant:** the head of a loop, a condition with `await` in it, and two lines in another order when one of them makes
  something. It stops at `test.concurrent`. A constant at the top of a file costs one run of Vitest.
- **What it does not know:** a promise that nobody waits for and that goes wrong is not red. Not every check that it does has a test of its
  own.
- **Give it a limit on a machine that others use too:** `systemd-run --user --scope -q -p MemoryMax=8G -p MemorySwapMax=0 <command>`.

## Move files with a plan

From the root of the repository, in a clean worktree. For a feature that goes into its folder,
[the guide](../../docs/crime-or-die/refactor/moving-a-feature.md) says what comes before and after.

```sh
git fetch origin && git switch -c <a name with refactor in it> origin/develop && npm ci
git add scripts/refactor/<yours>.mjs && git commit  # your plan, a copy of feature-fire.mjs

BASE=$(git rev-parse HEAD)
node scripts/refactor/<yours>.mjs --dry            # Every file, and what would happen to it
node scripts/refactor/<yours>.mjs                  # Makes the move. A second time it says "wrote 0 files"
node scripts/refactor/<yours>.mjs --verify $BASE   # Has to begin with "The same:"
git add -A games && git commit                     # the result, and nothing else

npm run lint                                       # No errors. Then the formatter has nothing to do
npx tsc --noEmit -p games/crime-or-die
npm run check                                      # The guard too
```

Then the lock on your own machine, 3 minutes. Give it 12 GB of memory: with a limit of 6 it is stopped halfway.

```sh
git worktree add --detach /tmp/base $BASE && (cd /tmp/base && npm ci)
node scripts/scenes-compare.mjs --base /tmp/base --films /tmp/films --strict
```

- **`$BASE` is always the commit right before the program ran.** And `--verify` is about the commit of the program: after the formatter
  it can be red, because then a line is cut in another place.
- **The run lists every file that still names an old path.** Change those by hand. In a document under `docs/crime-or-die/`,
  `scripts/docs-names.test.mjs` is red for one that you forget. It does not look at `refactor/` and `worlds/`.
- **Edits in comments are in the plan,** under `edits`, each with the statement, the old text, the new text and why. The proof expects
  exactly those, so no statement is skipped.
- **Nothing else should merge from the run until the merge.** A new file that names an old place makes develop red.

**Develop moved?** Do not merge it into a finished run, and solve no conflict by hand. Start again from the first line: a run takes
seconds.

### What makes a plan too old

It stops and says why before it writes anything, when

- a file or a name in its list is gone, or only some of the names of one statement are in the list
- a comment under `edits` is not there exactly once
- something new holds a moved thing back: `… would need X of play/town`. Then X goes along: add it to the list
- somebody takes the whole of a file that changes, in a way that no import shows: see "What part U9 added"
- a path to something that moves is in no import: a glob with it in there, a mock whose path waits under a name, `require`, or a path
  that is worked out. `shared/hidden.mjs` knows them all

It does **not** see a file that is read by its place on the disk, such as `join(import.meta.dirname, "../play")`. The run lists those
when they name the whole path.

## What part U9 added

| New                                                        | What it still refuses                                                                                                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **More old files may give to one new file**                | Two things with one name, also when one of them is only imported there. Two comments for its top. What stood first in its file, below other code             |
| **Code may go to a file that is there**, below what it has | The same. And when somebody has an `export *` of that file: a name could be there twice, and then JavaScript gives neither and says nothing                  |
| **`exports` makes something private visible**              | It adds the word `export` and nothing else. `edits` are for comments only: when one changes code, the move and the proof both stop                           |
| **Somebody may take the whole of a file that gives**       | To read there what moves: `town.Hero`, `door.town.Hero`, `const { carOf } = door.town`, `town["carOf"]`. For a value also `Object.values(town)` or `f(town)` |
| **A glob may see both files that code goes between**       | Only when its options say `query: "?raw"`, so it reads their text. When it sees one of the two, it stops                                                     |

- **The order of the plan is the order in the new file.** The proof is red when a line there reads something that is made below it.
  Then put that move first.
- **The proof looks at all of this by itself,** also at who takes a whole. It does not trust that the move stopped.

**When a value moves, it also stops where nobody can say what is read.** Only when somebody takes the whole of its file, or of the one
that it goes to:

- A part with the name of what moves, of something that is `any`. The TypeScript in here has no library, so `Readonly<Door>` is `any`
  to it, and so is `one` in `[door].map((one) => …)`.
- A whole that comes out of something without its name: `door[key]`, `Object.values(door)`, `JSON.stringify(door)`. But `{ ...door }`
  and `Object.keys(door)` go on: there each whole keeps its name, and the tests of the scenes do that.

**And at code that takes `import.meta` along,** because that is another thing in another file. A path in
`new URL("./…", import.meta.url)` can go to a file in the same folder.

**Nobody here sees these, so `tsc` has to:**

- `keyof typeof town` and `(typeof town)["carOf"]` when a value moves
- a `let` that moved, when its old file still writes it: an import cannot be written

**And nobody sees these at all:**

- a whole in something that is `any`, when no name says so: `Object.keys(x)` or `x[key]` of that `x`
- a whole that leaves an `any` under its own name, and is walked a line later. With `on` a `Readonly<Door>`: `const t = on.town` and
  then `Object.keys(t)` or `t[key]`; `const { town: burg } = on`; `({ town }) => Object.keys(town)`; `"isBig" in on.town`
- a door that loses its type: `(door as unknown as { … }).town.isBig(1)`, or `count(door)` with
  `count = (x: object) => Object.values(x).map(Object.keys)`
- a glob that reads text and uses how **many** files it found

A stop at the second and third of these would fire at things that have nothing to do with it, in every run. **What guards them is
small and by hand:** only the six wholes of `casino/` in `scenes/door.ts` are in reach. So who moves a **value** out of
`casino/blackjack`, `board`, `claw`, `dice`, `pusher` or `slots` lists in the pull request every read of that whole through the door.

## What part X0 added

For a feature that goes into its folder with all of its layers and tests in one run. **`feature-fire.mjs` is the example to copy,** with
`files`, `beside` and `moves`. Started today it writes 0 files, because fire has moved:

| New                                                          | What it still refuses                                                                                    |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| **A file may move and give some of its code to another one** | Nothing new. Its types go to `types.ts`, and the rest of it to `rules.ts`                                |
| **A whole test may go to another folder**                    | When a glob finds it at one of the two places only: then somebody has one test more or less              |
| **A file with a line in a list may too**, such as an action  | The same, and only when the glob stands in a test and asks for what the file gives, not for its text     |
| **`beside`: pins and style sheets go along**                 | A style sheet with a path in it, a glob that finds one, and when the old and the new file are both there |

**Only the code and what is under `beside` is compared,** with every byte of the commit before the run. For the rest:

- **`--verify` stops when anything else in the repository changed,** and says what: a pin that is not in the plan, `vitest.config.ts`, a
  document. Read that by hand, and name each with `--also <file>`. Then the proof says `NOT LOOKED AT` about it. Right after a run, in a
  commit with nothing else, there is none.
- **A style sheet that another one imports stays where it is.** Nobody writes an `@import` new, so the move stops, and the proof too. Take it
  out of that sheet first, in a pull request of its own.
- **The run lists what still names an old path,** also in `test-times.json`, `vitest.config.ts` and `scripts/tests-to-run.mjs`. Change those
  by hand. A test under `ALONE` in `vitest.config.ts` that is not found there stays green, without a process of its own.
- **It also lists a name without its folder,** such as `part.ts` in a comment, when it stood beside that file and now means another one or
  none. Only in code: in a document nobody can say which `part.ts` it is.
- **And the files that gave something away.** The tool keeps the comment at their top, and it can tell of what is gone. Read it again.
- **Run `npm run check` before you open the pull request.** The guard has a test that takes files of the real game as its example. It was red when
  one of those moved, and no test of the game says so.
- **Not seen:** a file that is read by its place on the disk, and a name in such a list that is put together out of parts. Nor a glob in a
  test that counts the files it finds, or uses their names or their order. The tool goes on there when it finds each at both places. Today
  no test does that.

## What the proof looks at

`shared/proof.mjs` reads both sides and shares only the plan with the move:

- every statement that is no import: the same text, with its comment, in the same order
- every name in it: made in the same file, after the move, and called the same there. So `diceOf` of a city is never that of a spot
- every import: the same thing, straight from the file in the plan. A type stays a type, a value a value
- nothing is exported that was not before, so nothing is handed on from its old place
- the comments above the imports, where the imports stand between the code, and the end of the file
- a new file has the comment of the plan at its top, its imports, its code and one line break. Nothing else, so no `@ts-nocheck`
- no file makes something and imports another thing under that name
- nobody takes the whole of a file that changes in a way that no import shows

`shared/order.mjs` takes each of the 1,009 files as the first one that loads, so every page, the host, the map maker, the command line
and each test:

- **No file reads a value of a file that did not run yet.** With each first file, every read of every file is held against the order:
  some 290,000 times. What runs while a file loads is followed into each function and class that it calls or hands to a call, also in
  our own packages, and all that stands in those is counted. That is too much rather than too little.
- **In a file that got code, no line reads something that is made below it.** Everywhere else the lines keep their order.
- **Where that stops:** types are not asked. So what a function put into a list or a `let` is not known, nor what a package of others
  does. The top of the file says it in full.
- **Loud files run in the same order, and all of them still do.** Loud is a style sheet, and what touches something outside while it
  loads, such as `self` or React. The others only make their own things, so nobody can see when they run.

`map-alone.mjs` does not reason but looks. It really loads each file of `map/` alone, and compares everything at
its top, also what is private, with a world in which all of `map/` was loaded.

**What none of them sees:** that a file changes a thing of another file while it loads. The guard sees that: "Files changed on load"
has to stay 0. That was tried: `next()` of a file with a counter counts, with `++n`, with `n += 1`, with `LIST.push(1)`, as a method,
and also when nobody uses the answer. And how fast it is.

## How fast it is

There is no script for this here: what has to be timed is another thing each time. But measure it like this, or you see what is not there.

- **Each version in a process of its own, and in turns:** old, new, new, old, and so on, six times. Of every moment the quickest play counts.
- **Never two versions in one process.** There the second one was up to 17% quicker, also when both were the same code. In part N4 that
  looked like a page that got 17% slower. It was 1 to 4%.
- **Put the old version in twice.** What those two differ is the noise, and nothing smaller than that is a result. It was 4.5% on a busy
  machine.
- **Time only what changed.** Make what goes in once, such as 1,200 messages, and give all versions the same.
- **Take the work out,** to see what the new shape itself costs: an empty message showed that walking along 28 parts takes 0.14 µs.
- **Compare what comes out,** or a version that does less looks quick.

## Their tests

```sh
node --test scripts/refactor/codemods.test.mjs           # 20 s, or 50 s on a busy machine
DICE=42 node --test scripts/refactor/codemods.test.mjs   # other games for the last test below, and it says how many
```

- A tiny game goes through the same move and proof. Then somebody makes a mistake in it, and the proof has to name it.
- For the order of loading Node is the judge: it really loads 200 small games made by dice, and whatever it finds read too early, the
  proof has to name.
- The same for the move itself: 4,500 small games and a move in each, all made by dice. Most moves are refused. Of the others Node
  plays the game before and after, and whenever it is another game, the proof has to be red.

`npm run check` runs every `*.test.mjs` under `scripts/`, so these too.
