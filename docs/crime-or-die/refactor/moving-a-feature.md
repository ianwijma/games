# Crime or Die: how a feature moves into its folder

For parts X1 to X34 of [the plan](plan.md). Written after the pilot, the boat races (part X0). **`features/races/` is the example:** when this page
and that folder say something different, the folder is right.

Read first: [AGENTS.md](../../../games/crime-or-die/AGENTS.md) of the game, above all "A feature folder", "The guard" and "Traps". What a list wants is
in the comment at its top.

**A program that this page names with `81f9eb061:` in front has done its work and is gone.** Git has it, to look at or to copy:
`git show 81f9eb061:scripts/refactor/<name>`.

| Word        | What it means here                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| hub         | A file that nearly every change meets, such as `town.ts`: see "The hub files" in `AGENTS.md`                                                            |
| the guard   | `scripts/check-structure.mjs`: who may import what                                                                                                      |
| the lock    | The job `the same as its base`: every scene, played on your pull request and on its base. [Its rules](../../../games/crime-or-die/src/scenes/README.md) |
| the door    | `scenes/door.ts`: the only file through which a scene reaches the game                                                                                  |
| pins        | What came out of a test on the day somebody stored it, in a `.json` beside it                                                                           |
| the planter | `scripts/refactor/plant.mjs`: makes small mistakes in the code, in memory, and says which ones no test sees                                             |

## Three pull requests, in this order

|                          | What                                                            | What a reviewer does |
| ------------------------ | --------------------------------------------------------------- | -------------------- |
| **1. Tests**             | What nobody sees yet gets a test. No code of the game changes   | Reads tests          |
| **2. Through the lists** | Every hub reaches the feature through a list. **No file moves** | Reads a small diff   |
| **3. Into the folder**   | One run of a program, for all layers at once. No edit but names | Reads a proof        |

**Why not into the folder first:** as soon as one file stands in there, only a list may take a value from it. The guard is red for every hub that still
does. And a diff in which files move and code changes cannot be read.

**The reviews are what takes long, not the work.** So make no more of them than you need:

- **A step can be empty.** Does every hub reach your feature through a list already, and does a test see every line? Then that pull request is not there. Say so
  in the next one. Hiding in bins is like that: a `Part` in `world.ts`, and its lines in `play/actions.ts`.
- **The example of a small feature is `features/bins/`,** only `player.ts` and `actions.ts`, with `81f9eb061:scripts/refactor/feature-bins.mjs`. It is a part of a player
  with a state of its own, and two buttons. Its field in `world.ts`, `binned` and its calls in a step stay there, and only the import changes. It has no
  `types.ts` and no `icons.tsx`: nobody else names a type of it, and its pictures are those of other buttons too.
- **The example of one that nobody sees on the screen is `features/callers/`:** `rules.ts` with a step, `host.ts` with a report, and `page.ts` with what a page sends and
  two events. It was a field of `Town`, so its second step was real (#542).
- **The example with a bit of everything is `features/banks/`:** rules, a player, a button with its picture, places, marks, a report, a page and words on the board. `features/holdups/` also has
  a drawer, and `features/burglary/` a part of a player that was cut out of a class of others.
- **The example of a big one is `features/jobs/`:** every layer but a sound, something in the save of a round, an app and a line in one style sheet, and a family of
  six in one list. #576 is its second step, #583 the cut of its screen.
- **A small feature may put 1 and 2 in one pull request,** in separate commits, when the second can be read in ten minutes. Five of the six after the pilot did; for the bins step 2 was empty. The folder is always one of its own.
- **Open first, and play the long evening after,** while CI and the reviewer are at work. With more features at once the lists move faster than you can prove: for the burglary develop moved three
  times between the proof and the opening.
- **Is the second one big? Cut it in two:** first the town, the network and the page, then the drawing, the screen and the sound. The pilot did.

| The pilot      | Look there for                                                                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------------- |
| #412, #419     | The tests                                                                                                       |
| **#423, #429** | **How each layer became a file of its own.** `git show 1050512e:games/crime-or-die/src/play/races.ts` and so on |
| #441           | The last method on the town, that only a scene still used                                                       |
| #444           | The run, its proof, and what came after it by hand                                                              |

## Before you begin: is it a feature, and what is in your way?

**Ask first whether it is a feature at all.** Who makes it, and who asks it? What everybody asks, or what another feature takes values from, is the floor that features stand on. That is no failure of your
part. Six of them came out smaller than the plan had them:

| Part            | A feature, with a folder                                  | The floor, that stays                                                                 |
| --------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| People in shops | Nothing: `features/callers/` takes values from them       | All of it. `shops/inside.ts` was cut by subject, and there is no folder               |
| Driving in      | Who makes a hole, and who draws it                        | What is left of the building with a hole in it: fire, blows and hold-ups ask that too |
| Warehouses      | The big door, and supplies that go on a truck             | The building. The jobs and the drawing ask it                                         |
| Glass           | Who breaks shop windows, and what comes in through them   | How anything breaks and what that pays, blood, bits and poles                         |
| The day         | What somebody sees and does of it: morning, night, report | The days of a round themselves: 22 files ask what a day is                            |
| Safehouses      | Coming home, and the door at the water                    | The building, the upgrades, and where a day begins: a number in every save            |

**Then ask the guard.** Make the plan of step 3 first, run it, let the guard talk, and throw it away. That takes ten minutes, and it names everybody who takes a value from you.

**The guard only sees imports.** So look for these yourself, by the names of your feature: methods of `Town` and `World` that are about it, what
`Mirror` replaces of those, its drawer inside a file of others (`drawHits` was in the one of the jobs), and its words on a screen of others.

```sh
node scripts/refactor/feature-<f>.mjs && node scripts/check-structure.mjs   # copy feature-fire.mjs for it
git restore . && git clean -fd games                                       # only with nothing else in your worktree
```

Who takes a **value** from you is one of these. A type is never a problem: it goes to `types.ts`.

| Who takes it                                                                        | What you do                                                                             |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `town.ts`, `mirror.ts`, `city.ts`, `wire.ts`, `world.ts`, a screen, a drawer        | Step 2: it goes through a list                                                          |
| Code that is a layer of your own feature, such as the handler of its report         | That moves along, and may take it                                                       |
| Another feature, or any other file that asks a small question (`placeOf`, `isShut`) | It stays in `play/`, in a small file of its own. Step 3 takes it out by name, see below |
| `play/actions.ts`, `play/places.ts`, `designer/wheelsigns.tsx`                      | A list, by part F5: see step 2                                                          |
| `draw/mapmarks.ts`, `room/apps.tsx`, `designer/ownapps.tsx`, `room/boardparts.ts`   | A list, by part F6: see step 2                                                          |
| A weapon that you only name, such as `isWeapon` or `"rocket"`                       | It stays where it is. Weapons are `people/arms.ts` and `people/arms/`, by part F7       |
| `room/round/`, `room/acts/`, `room/mirror/`, for a round or an event                | That is your own code already, and it moves along: see "The round"                      |

**`people/arms.ts` is a list,** so a feature takes no value from it. On the owner's device its `host.ts` asks the player: `hasGun` of `Visitor`, as in `features/hitlist/host.ts`. Who plays has no such getter on a page.

**Such a small file needs no step 2, and a drawer in a file of others needs no file of its own in step 2,** only its name in the list, as `till: HOLDUPS`. The run of
step 3 takes both out by name, and then the proof sees them too: `moves` in `81f9eb061:scripts/refactor/feature-holdups.mjs`, for `play/tills.ts` and `drawTill`. What was private and both need now goes under `exports`. The small file takes the place of your old one in
`typeCircles`, when it is in that circle. **Not so for a piece of the board:** a test finds those with a glob, so it gets a file of its own in step 2, and that one moves whole.

## Step 1: tests

From the top of the repository, as all that begins with `scripts/`. What begins with `src/`, and Vitest, goes from `games/crime-or-die`.

```sh
P="systemd-run --user --scope -q -p MemoryMax=6G -p MemorySwapMax=0 timeout -k 5 1800"
PLANT="node --max-semi-space-size=64 scripts/refactor/plant.mjs play/<f>.ts <names> --scenes none --tests src/play/<f>.test.ts"
$PLANT --list      # which mistakes there are, and how many
$P $PLANT --fast   # while you still write the tests
$P $PLANT          # the list for your pull request
```

It plants mistakes in memory and says which ones no test sees. Do that for every layer. What it misses gets a test, or a reason why nobody can see it.

- **`<names>` are the members of the class, and what stands outside of it,** with commas: `here,climbsIn,climbsOut,boxOf`. Not the class itself: with `Hideout` it
  says "There is no Hideout". Of handlers and happenings it is the name of the whole object: with `leaves` it says "There is no leaves", and with `CALLERS` it works.
- **What was missed comes at the very end.** When the time is up before that, you see nothing of it. Give it more, or do it in two halves: `--part 1/2`.
- **Tests on paper are worth it.** `testrace.ts` is a town with only what a race asks of it. 46 tests take a second, and somebody can stand exactly where
  it just counts. They found what the scenes missed: of a sample of 32 mistakes the scenes missed 12.
- **Make up the map, and nothing else.** `features/ferrycars/testferrycars.ts` has two shores with a road each, and on it the traffic, the town and the player of the game. Then no fake can be easier than
  the game, and a minute of it takes a second. A road needs a point every few metres, and three ways from one end to the other, or the traffic does not find it.
- **The real `LiveCity` is cheap too,** over the city `PLAIN`: four seconds for the first one in a file, and about 0.15 for each after it. `features/hitlist/host.test.ts` does that.
- **Write that test first, and plant against it alone.** For hiding in bins the full run took 22 seconds so, with 112 of 119 seen. Against the old test, that
  makes a town each time, it had no end after 11 minutes: without `--fast` everything that it misses gets a process of its own. So ask the old test only
  about what the new one missed.
- **A small thing in a slow file gets a test on paper of its own,** and not the stored pictures. `draw/loose.test.ts` has how a container floats: 29 of 29 in a second. Against the pictures the planter had no end,
  and no picture had a container in the water at all. The drawers of driving in against `frames.test.ts`: no end after five minutes. Plant such a few lines by hand.
- **Look first at what a page does by itself, and at what it answers.** A report that goes missing is seen nearly always, that hardly ever.
- **Pins:** let the test print the values, and put them in the `.json` with `Write`. Never `PINS=write`, and never again after this step.
- **A code of all numbers only holds for the first ten seconds of traffic.** The last digit of a sine and of a power differs per version of Node: GitHub has 24, and a pin made with 22 was red there. That grows
  until a car brakes a tick later. So pin what happens in words, and try it before the push: `npx -y --package=node@24 -- node ../../node_modules/vitest/vitest.mjs run <the test>`. And never begin a
  story exactly on a tick, nor with two things that are exactly as far away: then that digit decides at once.
- **A rounded number can stand on the edge,** and then that digit decides too. So shake it: change the last digit of every sine, power and root in the test, the same question always the same answer, and run it some
  twenty times. For the ragdolls one pin turned over, a hand against a car at exactly 1.995 metres, and three versions of Node had not shown it.
- **Quick planting needs short tests.** What runs at the top of a test file, as `const course = courseOf(city)`, is asked in a process for each
  mistake. Put such a call into the tests. What is kept for a city hides mistakes: pin its numbers instead.
- **Two small things that stop a test:** `away` and `shop` of `World` are getters, so a test that gives its own answer says `vi.spyOn(me, "shop", "get")`. And when the lint takes a helper that is called
  `after` or `before` for a hook of the test, call it `later`.
- **The setup of the tests swallows `console.log`.** A scratch test shows its result in an assertion.
- **Planting by hand without touching a file:** a Vitest config with a `transform` that replaces one text. 36 mistakes in ten minutes (X28). Let it print which test failed: a test that ran out of time is not one that saw it.
- **On paper, blow something up exactly in line with a wall** only in a shop that lies along the map, in its corner. At a slant the last digit decides.
- **Two tests on paper share one helper from the start,** as `features/safehouses/testdens.ts`: then the second of everything costs nothing. Such a helper has no hooks: [testing.md](../../testing.md) says why.
- **`vitest list` reads the code and does not load it,** so it counted 60 tests where 59 are played. Only with `--no-static-parse` it is a check. And `--json` comes last: in front of a file name it writes the list over that file.
- The pilot used the planter of #400 before its repairs, for most of it. What it lists now can be longer.

**Two of everything.** Ask of every test, before you open: is there a second one in it? A second player, officer, car, bag, vote, call, day or town. In one evening seven reviews found that hole, with tests that saw nine
of ten of the planter: the first hold-up that is not due yet stops the second, two people share one body, the grip of the police on your friend shows on your own screen, two fire engines at one fire have one clock. Go
through the code loop by loop: with one thing in a list `continue`, `return` and `break` are the same. The police asked itself that for its third file and found eight loops, before a reviewer did.

- **The example is `play/fight/two.test.ts`** (X19): one helper, `both(name, plays)`, plays each test twice, once the first of them does it and once the second, and every field of the class is in it.
- **The closest one is not the first of the list,** or nobody sees which of the two was taken.
- **Two islands are no twins:** other numbers for the same lines (X28).
- **Two clocks are two numbers.** The phone and the trains each have one. With the same number for both, seven mistakes went through.
- **Number 0 is somebody too:** the first car, the first player, the clock at the start. `||` where `??` has to stand is that mistake.
- **And somebody leaves the game, and comes back.** While they help, while they are helped, with money in their hands.

**What comes first: read one list with everything in it.** `play/fight/order.test.ts` does. A test that only listens to one kind of message never sees what came before it.

**What the planter does not think of.** Reviewers planted mistakes by hand after the planter was done, 89 in the pilot and a dozen or more in each feature after it. These went through. **The other common
one: the town on paper was easier than the game.**

| It stayed green because                                              | So in your test                                                                                                                    |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Everybody had the same boat, so nobody saw whose was asked           | Give two players different things                                                                                                  |
| It looked at a whole second, and the order inside one tick was wrong | Go one tick at a time: `advance(10)` until it happens, and look there                                                              |
| It looked at the end, and the sound came forty seconds late          | Look right after the first moment, and then that nothing comes twice                                                               |
| It never looked at a room without days                               | Ask that something does **not** happen, with a spy                                                                                 |
| It tried none and four boats                                         | Try none, one and many                                                                                                             |
| It asked a page once                                                 | Ask twice in one picture: the news may not change by being read                                                                    |
| It gave a line of the screen one `world` for good                    | Give a new one every time: in another city it is somebody new                                                                      |
| It faked what `World` says, and not the rule behind it               | Fake the lowest one: `inRing` of the races, and not `canRace`                                                                      |
| The thing itself was not in the list of walls, as it is in the game  | Look at what fills a list that you make up: a bin is a wall too                                                                    |
| On paper everything stood straight, and in the city at a slant       | Turn it once, with a negative `dy`                                                                                                 |
| On paper `take` told the same news twice, and in the game once       | Copy the real rule of what you fake: `take` of `Stands`, `nearby.ts`                                                               |
| On paper somebody who was sent in was still free, and went in twice  | The same: what the real call changes in somebody, yours changes too                                                                |
| It only tried a page and the host                                    | Who plays alone uses the method that a page replaces: call it as well                                                              |
| Only the first player was ever in the shop                           | Put the second one in there too                                                                                                    |
| The planter makes no mistake in a text, such as the key `0:12`       | Try the same number on another island, and the same words twice                                                                    |
| Whoever plays stood in the way of a shot, and was hit first          | Let them step aside before something is fired at somebody else                                                                     |
| Every throw of the dice gave the same                                | Give two different ones, and ask for what comes of both, in order                                                                  |
| The clock on paper never moved                                       | Let it jump a few seconds: what had to happen in between?                                                                          |
| On paper a list stayed the same one for ever                         | Make a new one each tick, as the game does with `people.walkers`                                                                   |
| The others took the dice first, and then the one it looked at missed | Throw that one first, and ask whether the two really touched                                                                       |
| A spy gave its answer for everybody, or never said for whom          | Answer only for the one who is meant, and store who was asked                                                                      |
| It gave new hands at the wheel at every look                         | Keep what the game keeps: a car that is stuck backs out after a while                                                              |
| It looked at a list only before something changed                    | Look before, and again right after                                                                                                 |
| Who went out had the first door of the list                          | Let two go out, each by their own, and let the doors look another way                                                              |
| The page was always that of the first player                         | `Object.assign(page, { me: "bo" })`: then a seat of 0 is a mistake                                                                 |
| The next call put back what the mistake had changed                  | Look right after the first one                                                                                                     |
| Who left the game kept their cash, and the real room takes it        | Read what `room/game.ts` does around a call of `LiveCity`, as `playerGone`. `TestRoom` has `leaves(n, inRound)` and `comesBack(n)` |
| A spy on a system only said where                                    | Ask for every argument: how high, and who                                                                                          |
| The town on paper did nothing back                                   | It does in the same step what the real one does: who fell enough is down, what breaks is gone, a grenade flies                     |

**A cut of a file into pieces makes the last two, the one about the clock, and "every throw of the dice gave the same":** something is read once where it was read each time. And two more: a field that is set one step later, and `this` that is another object in a callback. Plant
those by hand before you cut. For the people in shops nine of 15 such mistakes went through tests that saw 1,094 of the 1,128 of the planter. **Then plant the same ones against the code after the cut:** each has to be
red in exactly one piece. That is the best proof of a cut there is, and #638 (a patrol of the police) has it at the top of its text. Two things about that:

- **A default can stand twice after a cut:** in the line of the class and in the piece. Plant that mistake in both, or nothing turns red.
- **Test a piece by the line of the class,** one spy for each. Else a piece calls its neighbour, past the class that a page replaces, and nobody sees it: `play/fight/lines.test.ts`.

## Step 2: through the lists

**Each layer becomes a file of its own, where it stands now.** Only what you need. What a list takes is called as the feature, in capitals, in every
layer: `RACES`. The class of the rules is `Races`, and that of a page `RacesOnPage`. A `Part` of a player that is there already keeps its name.
The names in the second column are those of the pilot right before its run. They are gone since, so look at them in commit `1050512e`.

| Layer    | Until step 3 it stands in | What it is                                                                     | Its line                                                                                                          |
| -------- | ------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `rules`  | `play/races.ts`           | A class that gets the `town`, and only keeps it                                | `SYSTEM_CLASSES`, and one for each thing it does: `BEGINS`, `BEFORE`, `STEERS`, `TICKS`, `AFTER`, `DAYS`, `HEIRS` |
| `player` | `play/world/racing.ts`    | Functions that get `me`. With a state of its own: a `Part`                     | A field or a line in `world.ts` or `indoors.ts`                                                                   |
| `page`   | `room/mirror/races.ts`    | A class on top of the rules: what a page sends instead, and what only it knows | `PageSystems` and `PAGE_CLASSES`. What it does by itself: `FOLLOWS`, `PICTURES`, `BREAKS` and `NIGHTS`            |
| `wire`   | `room/wire/race.ts`       | A `WirePart`: `near`, `pack`, `read`, `hear`. See "Your part of the message"   | Its own place in `LIST`, `GATHERS` and `HEARS` of `room/parts.ts`                                                 |
| `host`   | `room/hear/race.ts`       | `{ … } satisfies Partial<Handlers>`                                            | `LIST` of `room/handlers.ts`                                                                                      |
| `draw`   | `draw/races.ts`           | A `Drawer`                                                                     | Its own place in `draw/drawers.ts`                                                                                |
| `hud`    | `room/race.tsx`           | A `HudPart`, or a `LinePart` for what only a room has                          | `designer/hudparts.ts` or `room/lines.ts`                                                                         |
| `sound`  | `sound/races.ts`          | An `Ear` or a `Hum`                                                            | `sound/parts.ts`                                                                                                  |

Three more layers come from part F5: what somebody can do on the action wheel, and the places on the phone. The races have the first two, and no places:

| Layer     | Until step 3 it stands in | What it is                                              | Its line                           |
| --------- | ------------------------- | ------------------------------------------------------- | ---------------------------------- |
| `actions` | `play/actions/<f>.ts`     | An `ActionPart` for each button, `play/actionpart.ts`   | Its own place in `play/actions.ts` |
| `icons`   | `designer/wheelsigns.tsx` | The pictures of those: `export const race = <path … />` | `race,` in that same file          |
| `places`  | `play/places/<f>.ts`      | A `PlacePart` for each kind, `play/placepart.ts`        | Its own place in `play/places.ts`  |

And two come from part N6, for what is not of the town but of the round. The races have neither: see "The round" below.

| Layer   | Until step 3 it stands in               | What it is                                                                                                       | Its line                                   |
| ------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `round` | `room/round/<f>.ts`, `room/acts/<f>.ts` | What it keeps in the head and the save, `room/roundpart.ts`. And what somebody can ask of a round, `room/act.ts` | `room/roundparts.ts` twice, `room/acts.ts` |
| `page`  | `room/mirror/events.ts`                 | Beside its class: what a page does with its events, `room/happening.ts`                                          | `room/happenings.ts`                       |

- A picture never goes into `hud.tsx`: the wheel would load the style sheet of that one, and then the sheets come in another order.
- A picture that more buttons share, such as `hatch` and `out`, stays in `wheelsigns.tsx`. When you have no other, there is no `icons.tsx`.
- Two buttons that want the same answer ask it with `look.once(question)`.
- **The keys "use" and "deal" have an order of their own,** in `World.use()` and in `designer/press.ts`. That does not follow the list, and stays there.

And four from part F6: the marks on the maps, an app on the phone, a piece of the board, and a line at the top of it. **They stand in a file of their own already, so
there is nothing to do for them in this step.** In step 3 that file moves, and in the list only its import changes. The line stays where it is.

| What                 | Until step 3 it stands in                        | In your folder | What it is                                     | Its line                                            |
| -------------------- | ------------------------------------------------ | -------------- | ---------------------------------------------- | --------------------------------------------------- |
| A mark               | `draw/mapmarks/<f>.ts`                           | `marks.ts`     | A `MarkPart` for both maps, `draw/markpart.ts` | `SMALL`, `BIG` or both, in `draw/mapmarks.ts`       |
| An app               | `room/apps/<f>.tsx`, or `designer/apps/<f>.tsx`  | `app.tsx`      | An `AppPart`, `designer/apppart.ts`            | `room/apps.tsx`, or without a room `ownapps.tsx`    |
| A piece of the board | `room/boardparts/<f>.tsx`                        | `hud.tsx`      | A `BoardPart`, `room/boardpart.ts`             | `BESIDE`, `NEWS` or `OVER`, in `room/boardparts.ts` |
| A line at the top    | `room/lines.ts` itself: the job and the hit list | `hud.tsx`      | A `LinePart` as `RACES`, `room/linepart.ts`    | `LINES`, in `room/lines.ts`                         |

- **A mark:** `spots` says where, once for both maps. `small` and `big` say what each map does with it. With both it needs a line in both lists. What the
  police, the army and the helicopter share, `draw/lawmark.ts`, stays there.
- **An app:** the screen that it shows moves along. Its picture goes from `APP_ICONS` into `app.tsx`, or into `icons-app.tsx` when `hud.tsx` shows it too: that is so for
  the day and the jobs. Its style sheet is `app.css`, with a line under `sheets` in `structure.json` where the old one stood. `app.tsx` takes nothing from `hud.tsx`.
  What both show is a second file of `app`, such as `app-cards.tsx`: that one `hud` may use, and the guard knows it.
- **Its `id` is also the name of its key** in `play/keys.ts`. Another one, and the key opens nothing.
- **A piece of the board** says itself when it is there: else it gives null. `nameOf` is everybody's own name, and `name` says "You". A line gets the first one, as `name`.
- **Does it cover the game itself,** as the report at night? Then it is in `OVER` and says so with `covers`. `Board.tsx` needs nothing for it.
- **Only words about something that happened,** as when somebody was at the bank? Then it has `says` and no `Show`, and stands in `NEWS`: see "The round".
- **Of `hud.tsx` the guard asks one line.** Do you have more pieces, as the day and the jobs? `room/boardparts.test.ts` is red for each that you forget. It also has
  the order of all lists by name: a move changes nothing there, and a new piece is a word more.
- **A forgotten app,** one that is in two lists, or one that goes back to an app that is not there: `room/apps.test.ts` is red. A forgotten mark: `draw/mapmarks.test.ts`.
- **`Screen` of an app is made once,** never inside a function. Another one at every picture loses what somebody typed.
- **You need more than such an entry gets?** Add it to its contract, and to the one place that hands it over: `Board.tsx`, `play.tsx` for an app
  without a room, and `room/boardparts/lines.tsx` for a line.
- **To see that nothing changed:** `scripts/refactor/same-marks.mjs` for both maps, and `same-screens.mjs` for the phone and the board, with the names of your scenes.

**A line takes the place that its code has today.** Another place is another game, another message or another picture.

**You forgot a line?** From step 3 on the guard is red, and says in which list it goes. A sound that only your own `hud.tsx` calls needs none. The guard does
not see a `rules.ts` or a `player.ts` without a line: look at those yourself. And it only asks whether a list imports you: with the import, and without the line, it stays green. For a `hud` the
test `boardparts.test.ts` is red then.

**Leave the old name on the town until the end:** `get races() { return this.systems.races; }`. Then the tests of step 1 pass without an edit, and that is the
best proof there is. The getter and the names in the tests go last, in a commit of their own. The pilot took it away at once, so its tests changed along with
the code. With the getter left there all six test files pass as they were: the reviewer tried it. A town that a test makes up gets both names:
`{ races, systems: { races } }`.

**Do a hundred places ask it, as `town.ships`?** Then a program gives them the new name: `81f9eb061:scripts/refactor/ships-names.mjs` did 127. It asks TypeScript what stands before the dot, so only a town counts. Take the getter
away after it, and the compiler names who takes it apart, as `const { ships } = town`. It does not see a town that a test makes up behind `as never`: only running that test does.

**And test who asks your list, not only what is in it.** Both findings of the review of the ships' drawing were that: with the question to the list taken out of `draw/rounds.ts` a ship far away was gone, and all was green.
The same for who asks your system from outside, such as a burning bottle that flies off a deck: `play/oillit.test.ts`. **And when you change a call in another feature, plant in that line too:** Snow Day could stop opening
the big door of the warehouse, and its own test stayed green.

**How a field and a few functions become a system,** so that the tests of before pass without an edit:

- **A field that leaves `Town`** can have a getter and a setter there for one commit, as a method has one line that hands on.
- **Functions become a class:** change only their first lines, and let the formatter indent them in the next commit. With `git show -w` that is a few lines to read.
- **Until the run a new system in `play/` stands in the circle of types,** when what it was cut out of did. It gets a line in `typeCircles` of `structure.json`, and that goes out by hand after the run.
- **Is the class of a page the same one?** Then it needs only its line in `PAGE_CLASSES`, and none in `PageSystems`.
- **Is it called in the middle of a method of `Town`?** Then it gets no line in a list with an order, such as `BEFORE` or `TICKS`, and its method another name than `step`, in a commit before the lists. The ragdolls have `moves`, between the blood and the dogs in `dirty`. Write at the class why.
- **It is made together with the others, and reads nothing of the town yet.** What a constructor worked out before, such as a seed, is asked for the first time that somebody needs it.

- **A feature without a class needs none.** The rules of the garage are only functions, and what it keeps is in the head of the round. Then `rules.ts` has those
  functions as they are, without a line in `SYSTEM_CLASSES`, and there is no class for a page either. Do not make one only for the table above. `page.ts` is there when
  it does something with an event.
- **`types`** has no file until step 3: the program takes them out of the rules then. When nobody else knows a type of yours, there is none.
- **What stays where it is,** because it is no part of a feature:
  - the shape of a report (`Report`, `SHAPES`), of an event (`TownEvent`), and of an action (`Action` in `room/head.ts`). Who reads one is
    yours;
  - how a person stands and how they are drawn in it: the pose in `room/wire/pose.ts`, `draw/myself.ts` and `draw/others.ts`. Somebody in a bin is `"bin"` there, and
    `peeks` in `draw/marks.ts`. That is no drawer, and no list takes it;
  - a field that many ask for, such as `binned` on `Guest`.
- **What is one answer on a screen that many share** stays too, such as holding the big button. No list takes that yet. Its value goes to a small file, and
  you name it in your report. A notice at the top about something that just happened does have a list: `says` of a `BoardPart`.
- **A method of `Town` with a version for the owner's device stays on `Town`.** `OpenTown` in `room/opentown.ts` replaces it to push an event, and a system has a class for the town and one for
  a page, and none for that device. So `welcomes` and `runsDry` stayed, and `features/callers/rules.ts` calls them as `this.town.welcomes(…)`.
- **`take` in `room/city.ts` and `controls` in `room/mirror/saying.ts` go on naming their features,** with one call each on `town.systems.<f>`. That is no mistake for part X7 to
  repair. What they share is one question about the pose of somebody, and a list with two moments in it would hide why each stands where it stands:

  | In `take`, in this order | Part                       | Why there                                                                                            |
  | ------------------------ | -------------------------- | ---------------------------------------------------------------------------------------------------- |
  | `callers.loud`           | X04                        | It needs the pose from before. After `town.bang`, that calls it too with shop 0: the last one counts |
  | `v.binned`               | X16                        | With the new pose. A field that many ask                                                             |
  | `police.forgives`        | X13                        | Before their health is replaced: it asks for the old one                                             |
  | `mess.ignite`            | None: `play/mess.ts` stays | After they have their new spot                                                                       |
  | `docks.lifts`            | X12                        | Last: it asks where they stand, and whose car it is                                                  |

  In `controls` it is `docks.rig`, and the moment of a ferry. `leave` in `city.ts` names three in the same way: the casino, the jobs and the docks.

What goes with it, and which test tells you:

| You move                                          | You also change                                                                                                                                                                                                              |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| State, to `town.systems.<f>`                      | A line in `MOVED` of `scenes/shape.ts`. One inside another is fine: `"systems.races.race": "race"`. A `Part` that keeps its field in `world.ts` needs none                                                                   |
| A public method of the rules                      | A word in `ON_A_PAGE` of `pagesystems.test.ts`: `page` when a page replaces it, else `same`                                                                                                                                  |
| A method that a report calls                      | In `hear.test.ts` it keeps the name of the pins: `asks=asksRace`. **No pin changes**                                                                                                                                         |
| Something that a scene pretends, as `town.raceOf` | First a function in the door, in a pull request before this one. Then the scene uses it, then the code moves                                                                                                                 |
| A method of `Town` that `Mirror` replaces         | It becomes a method of the system, the class of the page replaces it there, and who called it calls the system. When the host uses the rule behind it, those are two methods: `holdsUp` for who plays, `begins` for the host |
| A thin method on `Town` or `World`                | It goes when nobody calls it. The compiler finds who still does                                                                                                                                                              |

- **The names in `System` are taken:** `begin`, `step`, `tick`, `has`, `wishOf`, `today` and `inherits`. `has` means that it steers this car, and `systems.test.ts` then asks for a line in `STEERS`. The cars on the
  ferry had a `has` that meant something else, so that became `keeps`, in a commit before the system.

Two more, from the burglary:

- **A class in `play/indoors/` of which only half is yours** is cut in two. Your half is a `Part` of its own, a field of `Indoors` beside the others, as `burgling`. It needs `[<the class>, "me"]` under `WITHOUT` in
  `scenes/shape.ts`, and its state under `MOVED.player`. The getters on `Indoors` that the big button and the hint ask stay there.
- **A rule whose answer `Town` only hands on,** as `by.hauled?.(…)`, tells it itself, at the same moment. Then it gives nothing back, and the class of a page can replace it.

**The page of a player:**

| Type                           | For whom                                                                                     |
| ------------------------------ | -------------------------------------------------------------------------------------------- |
| `PageTown`, `room/pagetown.ts` | **The class in your `page.ts`:** `declare protected readonly town: PageTown`. No constructor |
| `PageHost`, `room/part.ts`     | `hear` of your `WirePart`. It hands the news on: `systems.races.hears(race)`                 |
| `ThisPage`, `room/mirror/`     | Only the pieces there. What you need of it goes to `PageTown`                                |

**State that only a page has.** The docks (X12) were the first with that: what they heard of the cranes of the others, and what was on their own hook a step ago. It is a
field of the class of the page, and nothing else. `features/docks/page.ts` is the example:

| What                                | How                                                                                                                                                                            |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Its first value                     | Never out of the page: that has nothing of its own yet when a system is made. `new Map()`, `0` or `null`                                                                       |
| What moves by itself in a step      | `follows()`, and a line in `FOLLOWS`                                                                                                                                           |
| What a break or a night throws away | `forgets()` and `overnight()`, by those names, and a line in `BREAKS` and `NIGHTS`. `pagesystems.test.ts` is red when one is missing                                           |
| What it puts on its spot            | A method with a name of its own, and a line in `PICTURES`. `pagesystems.test.ts` has those lines by name: one that a move loses is red. **A new method without a line is not** |
| What goes up with every message     | A method that gives it, called by name in `controls` of `Mirror`: see step 2                                                                                                   |
| The fingerprint                     | In `MOVED.town`: `"systems.docks.had": "had"`, one for each field. And the name of the piece out of the list in `scenes-fingerprint.test.ts`                                   |
| The names in `ON_A_PAGE`            | `page` for each of those methods but `follows`                                                                                                                                 |
| Who looks at the piece in a test    | `pagebreaks.test.ts` does, as `mirror.hooks`. That becomes `mirror.systems.docks`. Nothing else changes there                                                                  |

- **It asks the page, and never takes its map of cars.** That map says much more, and who has it can write in it. `PageTown` has these, and they are enough for the cranes, and for
  the decks of ships too (X07):

  | Question        | Answer                                                             |
  | --------------- | ------------------------------------------------------------------ |
  | `numberOf(car)` | Its number in the town, or 0 as long as only this page knows of it |
  | `numbered(id)`  | The other way round. Every town has it                             |
  | `refTo(car)`    | Its name in a report                                               |

  And it can do one thing for you: `releases(car, seconds)`. Nobody holds that car any more: it moves by itself here for so long, and then slides to where the town has it.

- **Where something is between two messages:** `Track`, `mix`, `mixTurn` and `curve` stand in `play/track.ts`, because a `page.ts` takes its values as `play` does.
- **Who somebody is, in an event about people:** `lookFrom`, `dressedAs` and the type `Dressed` stand in `people/dressed.ts`, for the same reason. The order of `KINDS` in there is on the
  wire. **Another value of `room` that your `page.ts` needs?** When it knows nothing of a room, it goes down in a small file, in a commit before the lists.
- **You need another question?** Add it to `PageTown` and to `Mirror`, with a name that says what it asks, and not who asks it.
- **The rules of the town can be very few.** The docks have two methods, and a page replaces neither. The banks have one that does nothing, and a page replaces it. Such a class has no line in
  any other list of `systems.ts`, and needs nothing for that: `SYSTEM_CLASSES` asks for `System & object`. Keep the `& object`, or TypeScript refuses a class that shares no name with `System`.
- **It keeps nothing either?** Then the fingerprint has an empty `docks: {}` that the base has not. Your class goes under `KEEPS_NOTHING` in `scenes/shape.ts`, with the reason: where is what it
  knows? From then on nobody sees a `#private` field of it. The banks keep one field, so they have a line in `MOVED` and need none there.
- **It keeps only something that `WITHOUT` left out of the town already,** as the doors at the water of the safehouses (X25)? Then `WITHOUT` names it at your class, and that goes under
  `KEEPS_NOTHING` too. Any other field of it is still in the fingerprint.
- **What a break forgets is not the same for all.** The oil (X08) has no `forgets` and no line: it counts from the last message about each patch, and ends by itself after 9 seconds.
- **A class that is two features** is cut first. `Spills` was the oil and how a ship is lost (X08). Count what each method is about, and let each half ask the other through the town:
  `this.town.systems.oil.spill(…)`. A line of `systems.ts` that did both becomes as many lines as it had halves, at the same place and in the order from inside. What moved goes back in the
  fingerprint with a `!`: `"systems.oil": "spills!.oil"`. A counter that both need is one for each, under `WITHOUT`, with a test that they are equal: `room/spills.test.ts`.
- **A type that hubs and other features ask too** is no `types.ts` of yours: then a feature would take it from a feature. `Patch` of the oil, with the two questions about it, is in `play/slick.ts`.
  So `features/oil/` has no `types.ts`. It has no `sound.ts` either: the fire on the sea is one voice in the hum of all that burns.
- **The rafts (X11) only forget `floats`** after a break, so where the town has them. The rafts themselves stay where they are until there is news.
- **What lends something to a part keeps its shape.** `Machines` of a player holds a `yard`, and that is in the fingerprint with all that is in it. `MOVED` cannot put back what is gone. So
  the yard stayed, and only who makes it moved: `new Machines(yardOf(this))`.

**What only the owner's device has of it, beside the town.** The hit list (X34) was the first with that: `Aims` finds the places of the jobs. `LiveCity` in `room/city.ts` made it by name, and a hub may take no
value of a feature. So there is a list, `room/cityparts.ts`, and the class stands in `host.ts` of your folder:

| Your class                                                                | Its list                            |
| ------------------------------------------------------------------------- | ----------------------------------- |
| Gets the town, and may begin again after every night                      | `SYSTEM_CLASSES` in `systems.ts`    |
| Needs the live city (`housesOn`, `parks`, `robbed`), and outlives a night | `CITY_PARTS` in `room/cityparts.ts` |

- **It stays a field of `LiveCity` with its own name,** `live.aims`, made at the same moment. So the fingerprint, the door and the tests change nothing but an import.
- **A system gets the `Town`, and cannot reach the live city.** So what needs that goes in `cityparts.ts`. All else is a system, and then a page can have a class of its own for it. Here a page has nothing.
- **It outlives a night, whether it needs that or not.** What is about one town has to look whether that is still the same one, as `Aims` does for its boats: `this.known?.of !== town`.
- The safehouses (X25), the garages (X30) and the buyers (X31) did not need it: `denOf`, `sendsOut`, `ownCar` and `hides` need the live city, and it was agreed that they stay methods of `LiveCity`.
- **A picture that two apps show goes down to `designer/`,** because an app takes no values from `room/`: that of a car is in `designer/carpicture.tsx`, for the hit list and the cars that somebody wants (X31).

**Your part of the message.** Every stretch of it is a `WirePart` in `room/wire/` already, with all four, and stands in all three lists. So:

1. **Your piece in `room/mirror/` becomes the class of your page.** Its `hears` goes along as it is, `this.page` becomes `this.town`.
2. **Its line under `Itself` in `room/part.ts` goes,** and `hear` of your part says `systems.<f>.hears(…)` where it said `chopper.hears(…)`.
3. **Your `WirePart` goes to `wire.ts` of your folder,** with its constants, such as from how far it is told. In `room/parts.ts` only the import changes.
4. **What a page asks of your piece by itself** stands in four lists of `room/pagesystems.ts`: `FOLLOWS` (a step), `PICTURES` (a picture), `BREAKS` (after a
   break in the connection) and `NIGHTS` (after a night). In your lines `page.<piece>` becomes `page.systems.<f>`, and they stay where they are. Your line under
   `Itself` goes there too. What a break leaves alone on purpose has no line, and a test: `pagebreaks.test.ts`.
   **Something new for your page?** A method `follows`, `forgets` or `overnight` asks for its line: `pagesystems.test.ts` names it until that is there. What a
   picture does has another name for everybody, so nobody asks for a new one. Those that are there are pinned. A rule of the town that is called `forgets` already is something else:
   when that one has a line, as `callers.forgets` in `NIGHTS`, `pagesystems.test.ts` does not ask for it by name. The tests of a night do.
5. **Do you keep the number of a report?** `begins` and `renumber` of `Mirror` name you then, and go on doing so: `this.systems.<f>.…`. Why, stands at `renumber`.

- **All three orders are pinned with the names written out,** in `parts.test.ts`. A move changes none of them. Why each stands where it stands is above its list.
- **Does `hear` read what another part brought?** Then it says so: `WirePart<"table", "ack">`. The compiler refuses it otherwise.
- **Something on a deck:** `hearing.onDeck(o)`, for whoever stands behind `CARS` in `HEARS`.
- **A byte that two features share stays in `room/wire/`, and who gathers and hears it goes with each feature.** The rafts and the oil are the example: `AFLOAT` in
  `wire/afloat.ts` is a `Packs`, so only bytes, and has the one line in `LIST`. `RAFTS` and `OIL` are each a `TellPart` in their own `wire.ts`, with `near` and `hear`, and
  have a line in `GATHERS` and `HEARS`. So no feature knows the other one, and no byte changes.

**You moved state?** The types do not see who fakes it. Search the tests for its name in `Object.assign(me, { … })`, and run the three `scenes*.test.ts` alone: see Traps.
Three parts found that only on CI.

**The day.** What a town hears of the day, and what goes along into the next one, are lines in `DAYS` and `HEIRS` of `play/systems.ts`. What a page throws away in the
night is one in `NIGHTS`. Do not make another way.

- **`Day` grows.** Who needs more than it has adds it to `play/theday.ts`, and to `dayOf` in `room/game.ts`: the only reason to edit that file.
- **`HEIRS` is walked after every night,** in the same city and in another one. `isSame` says which of the two it is.
- **`LineNow` grows too,** the same way: see `room/linepart.ts`.
- By name, and that stays: `systems.finds.home`, in the constructor, `renew` and `begins` of `room/city.ts`. Where everybody begins is of the city.

**The round.** `room/game.ts` and `room/page.ts` know no feature by name, and you edit neither. `newfeature.test.ts` is red when one of them calls a part by its name.
**One exception:** when `Day` grows, `dayOf` in `room/game.ts` has to fill in what is new. That is about the day, and not about you. What a feature has there:

| It has                                 | It brings                                                                                      | Also a line in                       |
| -------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------ |
| Something in the save of a round       | A `RoundPart`: `begins`, `reads`, `hears`, and what it needs of the rest                       | `HeadParts` of `room/head.ts`        |
| Something to do in every tick of it    | `steps`, `dusk` and `dawn` of that part. What it remembers in between: `remembers`             | `DOES` in `room/roundparts.ts`       |
| Something of the head for the town     | `tells` of its part, for the owner's device and every page at once. Only for a page: `shows`   | None                                 |
| The same, but of the rules of a world  | A function in `TELLS` or `SHOWS`, such as how strong the police are                            | `room/tells.ts`                      |
| Something that somebody asks the round | An act: `{ job: { parses, does } } satisfies Partial<Acts>`. With `owner: true` only the owner | `Action` of `room/head.ts`           |
| An event that every page hears         | A happening: `{ hit(page, e, myself) { … } } satisfies Partial<Happenings>`, in its `page.ts`  | `TownEvent` of `room/wire/events.ts` |
| Words on the screen about that event   | `says` of a `BoardPart`, in its `hud.tsx`: `{ id: "hits", says: { hit(news, now) { … } } }`    | None                                 |

- **The compiler names what you forgot,** as a name that is missing in `{}`: a field without a part, a part with `steps` that is not in `DOES`, an action that
  nobody does, an event that nobody takes. An event that a page does nothing with goes in `QUIET` of `room/happenings.ts`.
- **For that it is `{ … } satisfies RoundPart<"farm">`,** and no type before the `=`. The lists refuse the other way.
- **Your half of a line in `TELLS` or `SHOWS`** is a function in your `page.ts`, at the same place in the list, and the other half stays. An example is `opensBanks`: the wallet stood in that
  line too, and is of the day.
- **Only `says`, and nothing to show?** Then there is no picture in it, and the file is `hud.ts`: `features/banks/hud.ts`. So it is when what it shows stands in `hud-line.tsx`: `features/hitlist/hud.ts`, and
  that one loads `hud.css`. `boardparts.test.ts` looks at both endings.
- **It does not say that you forgot the news.** A part that changes its field and emits nothing is green, and then only the owner sees it. A test asks for that event.
- **`KEEPS` and `DOES` are two orders,** and not the same one. The first is that of the fields in every save. The second is who throws the dice first, and pays
  first. Leave your lines where they are. `roundparts.test.ts` has both.
- **`reads` forgives exactly what it forgives today.** The jobs take anything, the garage refuses what has the wrong shape. People have saves of both.
- **What a part remembers keeps the name it has in the scratch today,** such as `empty`. It is in the fingerprint of every scene with a round under that name, and
  `MOVED` cannot put something back into `round.scratch`: then the scene stops. The compiler is red when two parts remember something under one name.
- **Tests:** `room/testday.ts` ticks the real game over a small city in a millisecond. `features/garages/round.test.ts` is an example.
  `newfeature.test.ts` has a feature that is made up, with all of the table above in thirty lines.
- **The scenes need nothing:** the pages in there hear of the head through the same function as the real one, in `scenes/round.ts`.
- **Something new in the save** turns the tests red that have a whole save written out: `roundparts`, `saveround`, `oldsave`, `actsround`. Add it there, at the
  end. A feature that moves changes none of them.

**From the jobs, a big one:**

- **Names that are taken in a system:** `begin`, `step`, `tick`, `has`, `wishOf`, `today` and `inherits` are what the town calls. A private method with such a name gets another one,
  and a private field too: the ragdolls counted their steps in `tick`, and that is `steps` now. The compiler says so. In `MOVED` first the system gets its old name, `"systems.ragdolls": "dolls"`, and then the field, with a `!`: `"systems.ragdolls.steps": "dolls!.tick"`.
- **Small things that others ask of your files** go out first, with a program that only has `moves`: then the proof says that nothing else changed. Code that
  moves may not need something of the file that it leaves.
- **Two screens in one file, with one sheet?** First its entry loads the sheet itself. Then the run cuts the code, and the order of the sheets is still the same.
  Then you cut the sheet by hand. `same-sheets.mjs` says whether anybody can see that, and its README when to take which tool.
- **A class of style that more features wear,** such as `.cod-job`, stays in a sheet of `room/`: `line.css` is what every line at the top looks like.
- **A scene that reads your state by its old name** needs a function of the door first. That goes along in the pull request before the one in which the scene uses it.

**From the casino house (X05), where money is:**

- **A rule that calls another rule of its own, that a page replaces,** as `sit` did with `stand`: both call a private third one, `getsUp`. `pagesystems.test.ts` is red otherwise.
- **The page has a name that is private in the rules,** such as `eyes`? Then a class on top of them cannot have it. Give the one of the page another name, and `MOVED` puts the old one back.
- **For money, ask of every way out whether it pays exactly once:** they get up, leave the room, both at once, the thing breaks, a save, a night. `features/casino/money.test.ts` does
  that in milliseconds: the real `LiveCity` of `room/testday.ts`, with a room of paper behind one door.
- **A player on paper:** `Object.create(Indoors.prototype)` with only the fields that your part looks at. Then every getter is that of the game.
- **A sheet of your own `hud.tsx` loads behind `designer.css`,** before all that `hudparts.ts` takes from `designer/`. So look whether a rule in it has to win from one that comes later now.

**From the fire (X18), of which others ask half:**

- **A file that is only half yours can move and give in one run.** `room/wire/fire.ts` stands under `files` with its new name, for what stays, and under `moves` with the names that
  are yours.
- **A type of yours in somebody else's file, that is the only one there with an import?** Then the run stops: "No imports left below the comment". Put it next to your class first, by hand.
- **Something that has to happen between two things that are no system** stays a call by name in `Town.step`, with the reason in a comment. In `BEFORE` or `AFTER` it would change places.
- **Look who shares a list.** No test saw it when two towns had one list of burning trees: make two towns, and light something in one.

**From the day (X32), that is half the core:**

- **Is it a guest in the round, or is it the round?** Put all of it in the folder once, with the program, and count who the guard names: for the day 30 imports in 22 files. Then what it is stays in the core, and only what somebody sees and does
  of it is the feature. That is no smaller answer.
- **A screen in a folder takes no value from `room/`,** and a screen nearly always asks a small question, as `madeIt(run)`. What others may ask goes to a file of its own in `play/`, a contract: types, questions, and the numbers that those are made
  of. What only the core asks stays where it was. `play/run.ts` is the example, and `81f9eb061:scripts/refactor/day-contract.mjs` cut it.
- **Who takes a whole file, as `import * as days`, stops the program.** Give it the names first, by hand, in a commit of its own.
- **Cut the screens before they move, by a program too:** `81f9eb061:scripts/refactor/day-screens.mjs`. One file for each layer, and then the folder is only whole files.
- **A hook that the whole board asks stays in `room/`,** as `buzz.tsx` and `jobcall.tsx`. Its card goes along. Its type stands where both can see it.
- **What the app and a notice both say** is a second file of `app`, `app-words.ts`: `hud` may use that one, and not the other way round.
- **Your line in `boardparts.ts` can need a row of its own** for good, between two comments: the formatter sorts `../features/…` to the front, and then your sheets load before those of others. `node scripts/check-structure.mjs` says where they went.
- **Draw every part twice in a test,** with everything that it gets made anew, and ask for the same element. A component that is made inside a function is another one at every picture: what somebody tapped is gone, and a clock begins again.
- **Ask every test for the second one:** two players, two days, two messages. The planter had 307 of 375 in the rules of the day, and eight mistakes about a second one still went through.

**From finds (X33), transit (X28) and health (X24), the last ones:**

- **A scene that names a field of the town** gets a function for it in the door, in the pull request with the tests. Then nothing stays behind on `Town`.
- **Neither the compiler nor the program sees a name in a text,** as `"town.bags"` in a test, nor a town that a test makes up. Search for the name between quotes.
- **What a constructor worked out is a field in the fingerprint.** As a getter it is gone there: give it back with `also` in `scenes/shape.ts`.
- **A list takes one file of a layer.** Has a feature more parts of a player, one of `World` and one of `Indoors`? They go together in one `player.ts`, by hand, in this step.
- **A class that one player holds, and that hubs name as a type:** let `player.ts` make it, and give the field a type of its own there, as `Travelling`. `world.ts` and `indoors.ts` may take both.
- **A hub that needs one function of an app** gets it as a field of `AppPart` that may be missing, as `says`. An app that needs the list of places may not ask `places.ts`: `PlaceList` hands over `where`.
- **What a map asks by another name** goes in `MOVED` of `same-marks.mjs`, or every picture differs.

## Step 3: into the folder

Copy `scripts/refactor/feature-fire.mjs`: `files` for whole files and tests, `beside` for pins and the style sheet, `moves` for what goes to `types`. Then:

```sh
git commit …                                             # the plan
node scripts/refactor/feature-<f>.mjs                    # 15 s. It lists what still names an old place
git add -A && git commit …                               # the run, and nothing else
node scripts/refactor/feature-<f>.mjs --verify HEAD~1    # 25 s. Has to begin with "The same:"
node scripts/check-structure.mjs
```

**The proof is about the commit of the run, and `HEAD~1` is the one before it.** After the commits by hand, check out that of the run first:
`git switch --detach <the run>`. On your branch itself it says "Not the same", because a comment that names another file counts too.

By hand, in a commit after it: all that the run lists, and in `structure.json` the name of the style sheet **at the same place** and your old file out of
`typeCircles`. Then the formatter, a commit of its own. In the tests of `scripts/` most of those names are made up: leave them.

- **`npm run format` also changes one line of `biome.json`.** Put it back with `git checkout -- biome.json`, or it goes along in your commit.
- **The tests that you wrote in step 1 belong in the plan too.** The guard and the proof are green when you forget one, and then it stays behind in its old folder.
- **A test of another feature can take your class.** The trial run names it. Give it a fake before the run, and look that one test outside both folders still walks through the two real ones:
  `indoors.test.ts` does that for the hotels and the burglary.
- **A test file about two features is cut before the run,** or the proof does not hold. `scripts/refactor/cut-by-subject.mjs` takes tests out, word for word, with the helpers and the imports that they use. Its `about`
  is one text, with the signs of the comment in it.
- **Look before the run whether a test takes a type of another feature, or a test of somebody else one of yours.** Often it does not need it: the list that it pushes into checks it already.
- **Two names in one statement of `exports` are one line in the plan,** or the proof expects the word twice.
- **After the run, search the comments for bare names of files too,** as `docs.ts` without a folder. The run only lists those with one.
- **An app that leaves `designer/apps/`** needs its import at the top of the list first, and `designer/hud…` goes by hand after the run.
- **A file that moves whole cannot also get code by `moves`:** the run stops with "Too old: … is gone". Do two files become one
  `player.ts`? Put them together by hand in step 2, letter by letter, in a commit of its own. Then the run only moves whole files.
- **It cannot take something out of a file without imports that still uses it** ("has no imports to add to"). Make that small file by hand in step 2, as `play/limp.ts` of the ragdolls.
- **Does the run take a file away from the one that loaded its sheet?** Then the proof says "Not the same". Let both halves load the sheet for the run, and take the line that is too much out in the commit after it.
  Does another feature wear that sheet too, as the message on the phone of a job does with that of the day? Then it is of neither: `Board.tsx` loads it itself, at the same place, in a commit before the run.
- **With the formatter the tree of the run is another one than without it.** Say in the text of the pull request which of the two you give, or a reviewer who makes the run again finds a difference.

**Then `npm run check`, all of it, before you open the pull request.** It took the pilot a red CI to learn that: the guard's own test had one of the moved files as
its example, and no test of the game says so. A new list for a layer that has one already shows there too, and not when you run only the guard.
A new `"*"` under `lists` in `structure.json` needs its file in the made-up game of that test, or some 40 of its tests do not run at all (X7).

**And the lint, that `npm run check` does not do.** Between 266 warnings nobody sees the one error, so ask for errors only, from the top of the repository. It also looks at the
tables in documents. Two pull requests were red by the width of a table, after "lint is green":

```sh
node_modules/.bin/biome check --diagnostic-level=error .
```

**And all of `src/scenes/*.test.ts`, when you add a field or a class, or when a piece of a page became a system.** Those look through all files, so no import picks them: `snap.test.ts` refuses a field that begins with `#`, because
the fingerprint cannot see it, and `scenes-fingerprint.test.ts` has a list of the pieces of a page. Two pull requests were red by that.

**Look at the exit code, and never at a `grep` or `tail` behind a check.** It hid an error twice: the last line of `biome` was "No fixes applied", and `tsc` ran out of memory, with exit code 134 and no line with "error" in it. Behind a
limit of 6 GB Node gives itself 2, and this game needs more:

```sh
NODE_OPTIONS=--max-old-space-size=4096 systemd-run --user --scope -q -p MemoryMax=6G -p MemorySwapMax=0 ../../node_modules/.bin/tsc --noEmit; echo $?
```

**And `git merge-tree --write-tree origin/develop HEAD`, after the last `git fetch` and right before the push.** Develop moves between your tests and your push, and GitHub starts no CI on a clash.

**The proof compares the code and what is under `beside`. Look at the rest yourself:**

| What                                                          | What the tool does                                                                                              | What you do                                                                                     |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Another file that changed: a pin, `vitest.config.ts`, a page  | The proof stops and names it. With `--also <file>` it goes on, and says `NOT LOOKED AT`                         | Read it. In the commit of the run there should be none                                          |
| A style sheet that another one imports, such as `sheet/*.css` | The move and the proof stop                                                                                     | Take it out of that sheet first, in a pull request of its own                                   |
| A list of tests, such as `ALONE` in `vitest.config.ts`        | The run names every line under "By hand"                                                                        | Change them. **Nothing turns red without it:** the test only loses its process of its own       |
| A comment that names a file, with its folder or without       | The same. A bare `part.ts` only when it stood beside that file                                                  | Change them                                                                                     |
| The comment at the top of a file that gave something away     | The run names the file, and keeps the comment as it was                                                         | Read it again: it can tell of what is gone                                                      |
| A glob in a test that would find your file no more            | The run stops, and names the test                                                                               | Let that test look at both places, in a commit before the run. Only for a file that moves whole |
| A file of which everything goes to `types.ts` by `moves`      | An empty file stays behind. With a comment above its imports the run stops: "No imports left below the comment" | Delete it, in the commit after the run. When it stops: move that file whole                     |

**Develop moved before you open?** Do not merge it into the run. Make the branch again on the new develop. The same for `part-out.mjs`: it only looked at the tests of the
develop that it ran on.

```sh
git fetch origin
git branch -f old && git switch -C <your branch> origin/develop   # on top of another pull request: its branch, and not develop
git cherry-pick <the plan>                               # and the tests before it, when they are in this pull request
node scripts/refactor/feature-<f>.mjs && git add -A games && git commit …
node scripts/refactor/feature-<f>.mjs --verify HEAD~1    # now, and not after the next commits
git cherry-pick <by hand> <the guide>                    # what came after the run, from the old branch
```

**With more features at once develop moves faster than a proof.** The casino house made its run four times. So keep the commits before and after it apart, and do this in a second checkout while the long proof plays in the
first: then it is three minutes each time. A conflict that `git merge-tree` names before it can be gone once the run is made again.

**Develop moved while it is open?** Then one merge commit is enough, and no new run: the proof of the run stays true for its own commit. In each list both lines stay, in the order of the game. A
pull request that GitHub calls conflicting starts no CI at all. That also happens when `git merge` finds nothing to solve, because files moved: then a merge of develop is all it needs. So it goes for a folder on top of another pull request, as soon as that one is in: `git rev-parse HEAD^{tree}` before and after says that no file changed. **Run the
types and the lint after every merge,** also after one without a conflict. The types see an import of a name that moved. An import that nobody uses any more is an error of the lint only in the lists that
`biome.json` names, and in all other files a warning: so for the files that you changed, read the warnings too. Biome shows the first 20 and stops: ask it about one file at a time.

**The order of the imports changes with the folder,** because `../features/…` sorts before `./…`. With a style sheet behind it that is another order of sheets, and then the
proof is red. So before the run that import gets a row of its own at its new place, between two empty lines with a comment, and the sheets get their new order in `structure.json`. After the
run the formatter puts the rows together again.

**`types.ts` takes nothing from another file of your folder.** What its types need comes along, a list as `CLUES` too. When all of a file goes there, move it whole: a file that is empty after
the run makes the proof red. What only your own folder asks can be a second file, as `types-card.ts`.

**A piece of the screen that stands in `designer/`,** such as the notice of the burglary, stops the run: the glob in `boardparts.test.ts` only finds a `hud.tsx` at the new place. Move that one file
by hand after the run: `git diff -M` may show nothing but its import, and its line in `hudparts.ts` stays at the same place.

**A line in `test-times.json` runs all tests in CI.** So that pull request takes as long as it can take. The line has to move along all the same.

**Buttons and places** go in the same run: `actions` and `places` are whole files. **A picture does not:** it is a part of the list in `wheelsigns.tsx`, so
`icons.tsx` is written by hand in a commit after the run. Compare it letter by letter with what was there.

## How to say that nothing changed

The game: the lock in CI plays every scene. Here, for the few that are about your feature, from `games/crime-or-die` in your worktree, and in one of `develop`. `$P` is that of step 1:

```sh
$P node src/scenes/play.mjs water/race water/clock --out <a folder for this side>
diff -r <the one folder> <the other> && echo the same
```

| What                  | How                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------- |
| Bytes                 | The pins of the wire. For more: `scripts/refactor/same-bytes.mjs`, see its README           |
| Pictures              | `frames.test.ts` and `boxes.json` without an edit. In CI: the pictures of both sides        |
| Sounds and the screen | A test that writes down what the mixer is told, and the HTML of every state: `hud.test.tsx` |

**For the bytes, name scenes in which yours is there, and plant one mistake with `--plant`.** In a scene with nobody on the street it found none in how people look.

**What `--base` wants is not the same everywhere:** `same-bytes.mjs` and `same-sheets.mjs` want a commit, and `same-screens.mjs`, `same-marks.mjs`, `same-actions.mjs`, `same-styles.mjs`, `same-police.mjs`, `same-cities.mjs` and `full-shop.mjs` a checkout.

**A sheet: was yours on the screen at all?** `same-styles.mjs` only compares what a walk of it has on the screen. Until #628 nobody cheated in one, so "the same" said nothing about the sheet of who stares at you in a casino. After a run ask `grep -rl 'cod-<yours>' <out>/head | wc -l`. With 0, let the game say that it is so: `whoStares` in that file gives the player an answer, and the real page draws it. Then change one pixel in the built sheet, and
see it red.

**Ask it rule by rule:** `same-sheets.mjs --base <commit> --of <your sheets>` names each rule of yours that met nothing. The day (X32) had none of its screens in there, and now 91 of its 94 rules meet something.
**To meet something is not to do something:** a rule of another sheet can win. The clock in the app Today asks for 34 pixels, and the sheet of the phone gives it 17. To see whether a rule does anything, change a pixel in that rule itself. How to add a
stop or a scene, and what needs a friend: [the README](../../../scripts/refactor/README.md#cut-a-style-sheet-or-load-it-at-another-place).

**A comparison can be green without you in it.** In `same-bytes.mjs` and in `play.mjs` a name of a scene that does not exist is no error: the day asked for `indoors/days` (it is `indoors/day` and `indoors/night`), and every byte was the
same, in three scenes without a day. So count the films, and look whether what is yours was there.

**`same-bytes.mjs` cannot load the old side?** Then your wire asked a file that is gone since the run. Put the old and the new one in `OWN`, at its top, and each side takes its own.

**A test file that dies behind 6 GB is not red.** Ask for it alone before you look for a mistake: `frames.test.ts` beside 94 others was that.

**A stop that looks at a thing waits for that thing.** One of `same-styles.mjs` said "with the bill" on a page that has none, and was green.

**Never `| tee /dev/stderr`** in a command that writes its output to a file: it empties that file.

**The speed, on a machine with others on it:** one run of old and then one of new says nothing. The police got +20% that way, and the old one differed 16% from itself. Let three play the same evening in turns, old, old once more
and new, in the bundle and on one core with `taskset -c 9`, as `same-police.mjs --speed` does from #638 on. After 95 turns it was -2.0%, and old against old 0.4%. Give both numbers.

**The long evening and the bots play two processes of 3 GB side by side,** so behind a limit of 6 GB the kernel stops them halfway. Behind a pipe, as `| tail`, that even ends with 0. Play them
one at a time, and only believe a line that says `the same`:

```sh
for s in evening bots/1 bots/2 bots/3 bots/4 bots/5 bots/6 bots/7 bots/8; do
  $P node src/scenes/play-long.mjs $s --against <the commit of that checkout> --base <a checkout of it, with its install>
done
git -C <that checkout> checkout -- . && git -C <that checkout> clean -fd games   # it replaced the scenes in there, also with new files of yours
```

**The lock as a whole, `scenes-compare.mjs`, does not fit in 6 GB either:** it is four processes. Play its parts one by one, with `play.mjs --part 1/2` on both sides, and compare the two folders with its `compareFolders`.

Without `--against` the long evening compares nothing, and ends with 0 when no rule breaks. **Do you have to merge while it plays from your worktree?** Do that in another checkout, or the game changes under the run.

## Traps

- **Taking a helper from a screen file takes its style sheet along.** `useBeat` brought `oddjobs.css`. Shared helpers of a screen go down to `designer/`.
- **Two pages load style sheets, a room and the map maker's, and they have to load them in the same order.** When they disagree, the bundler of the site
  (Turbopack) takes it that the order makes no difference. Then it may join two sheets in one file, and both pages get that. Whether it does hangs on
  their size, so moving a few rules is enough to set it off: in part Q6 a room lost the padding of its radio, and every rule in the source was right. **The
  same order is not enough.** It can join what they share, and then a sheet of only one page that stood in between comes behind all of it: a room with a
  controller got another ring that way. So our rule is: what both share stands together, in the same order, and what only one page has comes behind it.
  **The guard holds less than that.** By the two lists under `sheets` it is red for another order and for a sheet in between. It lets a sheet of one page
  stand before the shared ones, and it looks at no `import()` and at no page without a list. **After every move of a sheet compare the real build,** on both pages: `same-styles.mjs`, see [the README](../../../scripts/refactor/README.md#move-a-style-sheet-or-a-part-of-one).
- **`handleOf` gives out a number when somebody is named for the first time.** So the order of `GATHERS` is in the bytes, and a part that names people or
  cars cannot stand elsewhere. In `HEARS` a part that asks for a car stands behind `CARS`.
- **A page cannot replace a field with a getter.** The field of the rules wins, and TypeScript says so. Make it a getter in the rules first.
- **From inside:** when the rules call their own method that a page replaces, the page sends where it did not. A test names those calls.
  **Did that call go by way of the town, and so always meet the one of the page?** Then it still has to: `this.town.systems.rafts.comesOff(key)`, and not `this.comesOff(key)`.
- **A test of another feature that needs your system** takes it out of the list: `new SYSTEM_CLASSES.rafts(town)`. So does `features/oil/testoil.ts`. Its type is `Systems["rafts"]`.
- **"… would need … of …":** a piece that the run takes out may use nothing of the file that it leaves. Turn it round: move the whole file, and take out what stays behind. So
  `draw/piers.ts` became `features/rafts/draw.ts`, and the holes went to `draw/pierholes.ts`. Or give that one function a small file of its own in `moves` of the same run. It stops for a type too: a screen that is cut out of a file whose
  type it takes goes by hand, and then you compare old and new line by line, sorted.
- **You cut a file in two, and both halves use `const { hypot } = Math`?** Then they take values from each other. Write `Math.hypot` in the smaller half, in a commit before the run.
- **Colours that both a drawer and the maps use** stay in `draw/`, in a small file: `racecolours.ts`.
- **A `scenes*.test.ts` that ends with `SIGABRT` is not your mistake:** Node ran out of its heap. Run it alone, with `NODE_OPTIONS=--max-old-space-size=6000`
  and a limit of 8 GB. With 5000 it was too little for a reviewer.
- **The run stops and writes nothing?** Then it says why, such as a glob that would find one file less. When every feature will meet it, repair the tool
  with a test, in a commit before your run. The pilot had to do that more than once.
- **`part-out.mjs` ends with 1 when it stops, and says why.** That can stand below a long list of "No harm": so look at the exit code, and not at the first lines.
- **A class in no circle of types that you cut with it,** as a shop with its people: give what comes out of it a narrow type (`host`), with only what the pieces ask, and make visible what that names before the run. A constant or a small
  question that both sides need goes to a small file first. And who moves a test looks in `part-others.mjs` and the `part-plans-….mjs` too: an old path in there stopped the program on develop.
- **You compare old and new with `serialize` of Node?** Equal values can become other bytes, as a 1 that was worked out. Compare the values with `assert.deepStrictEqual`.
- **A table that is joined from lists has no compiler against a name in two of them.** When you cut the list of things in a room, of vehicles or of the colours of buildings, give the new list a line in
  `draw/listed.test.ts`: it asks that each name is there exactly once.
- **After `npm ci` look whether `node_modules/.bin/biome` is there.** On one machine it left 19 packages out without an error, and then the lint said nothing.
- **A getter on `Indoors` or `World` that only hands on** what your part keeps can go: who asked it asks the part, as `me.rooms.kick`. The field of the part stays.
- **Look whether the name of your new file is free, before you write it.** `play/docks.ts` was there already, about something else: where boats are sold.
  (That one is `features/dealers/rules-docks.ts` now.)
- **A type or a small question of your part that half of the game takes** goes to a small file in `play/` before the run, with a name that says what it is: a mat and who it is of is `play/pads.ts`,
  and not "what is left of the buyers".
- **`vi.mock` is invisible to the planter.** A test with it is not run for a planted mistake, unless it gets a process of its own. Make a small real city, with the one thing in it that you ask about.
- **A test about the edge of a tick** asks right before it and right after it. Exactly on the tick it is a matter of rounding.
- **Check what the text of your pull request says about a test, and count again before you write a number.** The pilot promised a test that was not there, and part X7 had three numbers wrong: of fields, places and tests.
- **First show that a test can fail.** One of X7 held "no report goes up" for a car that would not have sent one anyway. So let it hold first that it does go up when nothing is wrong.
- **A test makes names up in a text,** as `"floating()"` in the test of the keys, or writes one with `Object.assign(me, …)`. No compiler sees either: see "Traps" in `AGENTS.md`. Search between quotes before you move a name.
- **`import()` of a path that is worked out** stops every program that moves code. Read the text of that file instead.
- **You say that something has no test?** Search for the name of the function in all tests, and not for a file with its name. The wheel of a boat (X10) was tested in `wheel.test.ts`, with that of a car, and got the same tests twice.
- **`UNORDERED` of `scenes/shape.ts` asks where a field is shown.** State that `MOVED` puts back in the town keeps its word in the line of `Town`. A line for your own class does nothing there, and then the scenes are red by the order of a set.
- **A private method of the town that `townstep.test.ts` listens to, as `waves`,** stands by name in `scripts/refactor/part-plans-town.mjs` and `part-out.test.mjs` too. Only `npm run check` sees that.
- **Do not repair what you see.** An old bug is an issue on GitHub.

## Three that are not like the races

Checked on paper against the code of 1 January 2027. Where a reader would get stuck:

| Feature                      | What is different                                  | What to do                                                                                                                                                                                                                   |
| ---------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Shells and weapons** (X19) | A page has a step: `follows`                       | Done. What everybody asks of something that flies is in `play/flying.ts`. Who fights stayed: see "Weapons" below                                                                                                             |
| **Helicopter** (X14)         | State that only a page has, and no town of its own | Done. It has two classes in one `rules.ts`: see "A kind of police". `BROAD`, how wide one is for a bullet, went to `play/airborne.ts`, because bullets and rockets both ask it. `LIGHT` stayed: only its own drawer takes it |
| **Garage** (X30)             | It is in the save of the round                     | Done. Its part of the round moved as it was, to `features/garages/round.ts`. `sendsOut` and `ownCar` stayed in `room/city.ts`. The same for jobs, hits and buyers                                                            |

**Weapons (X19),** of which only what flies is a feature:

| What                                                                 | What came of it                                                                                                                       |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| What flies, and the fire of a bottle                                 | `features/shells/`, in every layer: rules, page, host, drawer and sound                                                               |
| How fast, how high and how wide each of them is, and the type `Pool` | `play/flying.ts`. Who fights, the fire, who wakes up, the message and who aims all take it                                            |
| `play/fight.ts`                                                      | It stayed, and is cut by subject into `play/fight/`: a field of every player, that the police, the cars, the shops and the screen ask |
| `play/shots.ts`, `town/gunfire.ts`, `town/blasts.ts`, `play/bang.ts` | They stayed: bullets of everybody, and every explosion, also that of a car                                                            |
| `town.bombards`, `town.flames`                                       | They stayed. The owner's device has its own `bombards`, and `flames` is two features in one list                                      |

- **No feature takes anything from `people/arms.ts`, also no type.** So `play/flying.ts` asks it: `fliesFrom(arm)` and `reachOf(arm)`, and it says itself what `Flying` is. On the owner's device `hasArm(arm)`
  of `Visitor` says whether somebody has one.
- **The drawer and the sound had no step 2.** They stood in a file with others, and `moves` took them out by name. Only what they took from a list had to go before it.
- **`import * as` in a test stops the run too.** Give it the names first.
- **A thin method with something that it takes when nobody gives it, as `out = false`:** once it is gone, the class and that of the page both need that. Call each of them without it in a test.
- **A comparison sees nothing of what leaves nothing behind.** A blow on another player only asks the town, and their own page does the rest. So `same-fight.mjs` also compares what the town was asked. **And then it
  still said "The same" for a blow twice as hard:** in that street nobody stood close enough to be hit. So plant in the comparison as well, and let it count how often everything happened.

**The garage,** of which half the game asks something:

| What                                                   | What came of it                                                                                                                                                                          |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `play/garage.ts` was only functions                    | No class. What only the round takes is `rules.ts`: a deal, the evening, the morning, a wreck, a save                                                                                     |
| The rest of it, that many ask                          | It stayed in `play/garage.ts`: `placeOf`, `badgeOf`, `floats`, `tuneOf`, `dealsAt`, `goodsAt`, `costOf`, `leftBehind`, and the lists that a report counts in: `DEALS`, `PLACES`, `STOCK` |
| `play/tuning.ts`                                       | It stayed: steering, the police, the town and `play/garage.ts` ask what a step of nitro or tyres does. Only the tank went, to `rules-tank.ts`                                            |
| `deals` of `Town`, that `Mirror` replaces              | Both stayed, one line each. Without a class there is nothing in the folder that a page could replace                                                                                     |
| `town.garage`                                          | The field stayed on `Town`: `buying.ts` and `selling.ts` of every shop read it. `tells` of the round fills it                                                                            |
| The flames, the sound and the bar of the nitro         | They stayed: each is in the middle of how any car is drawn, heard or shown                                                                                                               |
| `draw/garage.ts`, `shops/garages.ts`, `stands.garages` | **Another garage:** those are the car parks, and so is `play/garages.test.ts`                                                                                                            |

- **What goes needs what stays?** Then the program cannot cut that file: "… would need … of …". Turning it round does not help when the old name has to stay. So cut it by hand in step 2, letter by letter, and count the lines that
  went and did not come back: only imports and the word `export` may be left. Then the folder is only whole files.
- **Plant "only the first one" in the night and the morning too.** When only the first car went out in the morning, all was green: every test had one car at that moment.
- **For a save, plant "too strict" too:** a field or a part that this version does not know may not stop it. And for dice: that somebody throws for whom it makes no difference, and over how many sides.

**Something in the save of the city** (`room/saved.ts` and `saving.ts`) is no list either: cars, bags, found things and rafts, by name. Leave those lines there. They
call your system: `town.systems.<f>`. Never change what is in a save, nor the order of its fields: `oldsave.test.ts` and `saveround.test.ts` hold it.

## A kind of police

For the army (X15) and the police (X13). The helicopters were the first, and they have **two classes, each with a line of its own:**

| Class         | Its line                           | What it is                                                                                      |
| ------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------- |
| `Chopper`     | `chopper` in `play/branches.ts`    | What flies, and all of its state. It `implements Branch`, and its place is its turn at the dice |
| `Helicopters` | `helicopters` in `play/systems.ts` | What the town and everybody who plays ask: `flying`, `hit`, `rains`. It keeps nothing           |
| `…OnPage`     | The same in `room/pagesystems.ts`  | The second one on a page: `flying` is what it heard, and `hit` sends                            |

- **Why two:** a page has police too, and nobody runs them there. A branch has no class for a page, and a system has. And what is in `police` has to stay there: `MOVED`
  cannot put it back.
- **The system of the host keeps nothing,** so it is under `KEEPS_NOTHING` in `scenes/shape.ts`, as the docks.
- **Its rules never read a getter that a page replaces,** not even to look: `pagesystems.test.ts` is red. So `hit` takes `town.police.chopper.flying`, and not its own `flying`. A question
  that has to work on both, such as whether a bullet meets it, stands with who asks it.
- **No value comes from `play/policecars.ts`:** that is a list. For what gets through the armour of a car there is `town.wears(car, much)`.
- **`police.alone`, `hides`, `recognises`, `provoked`, `enraged` and `dice`** are all that it asks of the police. `testair.ts` in its folder has those on paper.
- **Its old test in a real street, `chase.test.ts`, also has two things of the police alone:** how the heat goes up, and what heat 5 pays. X13 can take those out.

**The army (X15) is a kind of police without a turn.** It comes in the cars of the police, as a `Patrol`. So it has one class, `Army`, last in `play/branches.ts`:

- **`Police`, `Patrol` and `Town` call it by name,** seven times, each where that code stood. Who calls what, and when, is a table at the top of `branches.ts`. A method in
  `Branch` that only one kind has would hide the order.
- **No state moved.** What it knows of a war is in the `File`, and the gun of a tank and whom a medic helps are with the `Patrol`. The patrol asks `army.gun()` for its gun and
  knows it by a type from `types.ts`. The class holds only `police`, and `KEEPS_NOTHING` allows that.
- **TypeScript refuses a class that shares no name with `Branch`.** `declare readonly tick?: never` helps, and leaves nothing in the code: `having("tick")` does not see it.
- **A line of `play/policecars.ts` comes from `rules.ts` too.** But only once that is in the folder: before, the guard counts that list into the circle of types. And the program
  cannot empty a file. So both cars went in by hand, in a commit right before the run.
- **Those rules take no values from `play/patrol.ts`,** or there is a circle of values: that one takes the list. Values that both need are in `play/afoot.ts`. They do take the
  types `Patrol` and `Officer` from there.
- **`people/arms.ts` is a list too.** A feature does not ask it for the number of a weapon. The cannon has its number in `play/army.ts`.
- **The circle of types is still there.** The rules and the turret left `typeCircles` in `structure.json` only because the guard does not count the files of a feature in it. The
  types still go round: `Police` has the list, the list has `Army`, and `Army` takes the type `Police`.
- **For X13: so that has to be solved with a contract in `play/`.** Once `Police` is in a feature, the army and the helicopters may not take its type any more. What the army asks
  of it: `now`, `town`, `strength`, `files`, `units`, `dice`, `clear`, `dispatch` and `nextFor`, and of a `Patrol` what is visible there.
- **For X13: of the army, `patrol.ts` still has what depends on `this.army` in the middle of a function:** no siren, how far they run, where a carrier stops, the way round their own
  car, and who shoots out of the window.
- **`same-police.mjs` has an evening in a tank.** Play it with `--at tank --seconds 75`: in the usual 30 only the first squads come.

## Your sound

The rotor (X14) was the first one with a line in `sound/parts.ts`:

- **First it gets a file of its own, `sound/hums/<f>.ts` or `sound/ears/<f>.ts`.** Most stand in a file with others, and share a table of distances such as `REACH`. Its own number goes along.
  One that shares nothing in there can go in step 3 at once: `moves` of your plan takes it out by name, as `81f9eb061:scripts/refactor/feature-day.mjs` did.
- **Read both lists of `sound/parts.ts` for one that is yours.** What you hear of a day was `bells` in the file of the sky, so no search for the day found it.
- **It keeps its name,** `rotor`, because a list of sounds takes functions and a feature can have more than one. Its place stays: only the import changes.
- **The loop itself stays in `sound/motors.ts`,** and its name in `sound/bank.ts`. That is a recording and no rule.
- **`sound/order.test.ts` has the order,** in a real city. What it does not have is from how far something is heard, and what of it changes. A test of a `Hum` on paper needs no more than
  `{ world, here, all }`, and takes a millisecond. An `Ear` has no `all`: it needs `world`, `first` and `out`, and often `here` or `dice`. What is only heard when it changes is made with `changes` of
  `sound/ears/say.ts`.

## Your drawer

Nearly all that somebody who plays brings into the picture has a line in `draw/drawers.ts` already. In step 3 its function moves to `draw.ts`, and the line becomes `oil: OIL`, **at the same
place.** Ask for the least you need, in `draw/part.ts`:

| Your function takes | What is in it                                                                                                                                           | An example                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `Drawing`           | `life`, `world`, `others`, `clock`. In the metro there is no more than this                                                                             | `features/races/draw.ts`         |
| `Street`            | That, and `view` (the edges of the screen), `camera`, `indoors` (the shop they are in), `level`, `passed` (seconds since the last picture), and `spray` | `features/oil/draw.ts`           |
| `Looking`           | `life`, `clock`, `view`, `camera`, `indoors`, `level`. For who looks into a shop while nobody plays: then you need a `peek` too                         | `drawRooms` in `draw/indoors.ts` |

```ts
export const OIL = { street: drawOil } satisfies Drawer;
```

- **`satisfies Drawer`, and not `: Drawer`.** Else every test has to give your drawer a whole `Street`, also when it only takes a `Drawing`. The list itself refuses
  an entry that does not fit.
- **What you leave for others is only `life.glows` and `life.bites`.** Both are empty again at the next picture. What else you switch on in `life` you switch off again.
- **Something that moves only on the screen** moves by `passed`, and not by the clock: a page can stand still for a while. **Only one drawer may walk `spray`,** or
  the drops fly twice as fast.
- **What it remembers from one picture to the next** is of one view, and a drawer is there once for all of them. So it goes in `viewstate.ts` and into `Street`, as `spray`.
- **Does `life.ts` take something of the file that it stands in, as of `draw/law.ts`?** Then it does need a file of its own in step 2: with the type `Drawer` in there those files are in a circle, and
  the guard is red. A program cuts it, with a proof: `81f9eb061:scripts/refactor/law-colours.mjs`. Colours that it shares go to a small file, such as `draw/lawcolours.ts`.
- **The rooms are the first line.** They say how high the floor is, for all that comes in there after them.
- **What takes long comes after the traffic.** In `enliven` the traffic goes on for so many milliseconds of a picture, so `park` stands behind it. In a test the clock
  stands still, and there that order makes no difference.
- **The order has its names written out** in `frames.test.ts`. A move changes nothing there. A new drawer is a word more, and something of it in the world `everything`,
  `quay` or `den`, in `metro` for a `below`, and in the view `peek` for a `peek`. With each of its two neighbours it is in one picture, which may be another one for each.

Which line is for whom:

| Line                   | Part           | What stays in `draw/`, because a pass or the room itself takes it too        |
| ---------------------- | -------------- | ---------------------------------------------------------------------------- |
| `rooms`                | Nobody: stays  | `drawRooms` draws the whole room, and says how high the floor is             |
| `kept`                 | X30 garages    | `denSolids` in `den.ts`: the room itself                                     |
| `wayOut`, `waterDoors` | X25 safehouses | `denIn` in `indoors.ts`: the garages ask it too                              |
| `fronts`, `bites`      | X23 driving in | `rubble`, `shards` and `PANE` in `room/broken.ts`: see below                 |
| `oil`                  | X08 oil        | `oilLight` in `oillight.ts`: `frame.ts` takes it                             |
| `stumps`, `rafts`      | X11 rafts      | `holesIn` and `holeMesh` in `pierholes.ts`: `viewground.ts` paints the holes |

**`drawHoles` went along with `fronts` as a whole file (X23):** `features/drivein/draw-holes.ts`. It has those three from `room/broken.ts`, and draws windows that are out too. The `drawHoles` of
`features/ships/draw-wreck.ts` is another one: ships that smoke.

**The docks (X12) have no line:** cranes are drawn without a player too, by `drawWorks` in the pass `finds` of `viewstreet.ts`. That stays there. Only the ring below
the hook of who works one is in `me`, with whoever plays.

**A drawing that a hub needs in the middle of its own (X07)** is no drawer. `loose.ts` lays a boat in the water, draws it, and goes on with the next. For the ships there is a list for that, `draw/hulls.ts`, asked by the name
of the vehicle, and `draw/hullpart.ts` says what one is. **Such a list is right when two hubs ask for the same thing, and a next feature can use it too.** Only one place asks, and nobody comes after you? Then the file stays in
`draw/`, as with the cranes. It is a look-up and no walk along a list: it is asked in every picture, for each loose boat and for each container ship far away.

## What the pilot did not prove

- **The list of sounds.** A race has no line in it: its line on the screen says when it is heard. The six after the pilot had no sound of their own either. The helicopters (X14) have one: see
  "Your sound".
- **Lines in `BEGINS`, `TICKS` and `AFTER`.** The police and the ships have those. A step on a page the docks have: see "State that only a page has".
- **`HUD`.** The race is a line of a room. `features/burglary/hud.tsx` is the first with a line in `designer/hudparts.ts`.

**More than one feature at a time works,** since 1 January 2027, with up to three at once. Two that change the same list conflict in one line, and the second takes the first in.
