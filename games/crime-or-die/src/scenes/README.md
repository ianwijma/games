# Scenes

A scene is a few players in a real room for 5 to 15 seconds of the game. The kit takes a fingerprint of every second and one
at the very end. The scenes of a pull request are played on that pull request and on its base. Code that only moved gives the
same fingerprints.

| File                               | What                                                                  |
| ---------------------------------- | --------------------------------------------------------------------- |
| `door.ts`                          | Where the scenes take everything of the game from                     |
| `shape.ts`                         | Its other half: what is in a fingerprint, and what is not             |
| `doorfiles.mjs`                    | That these two are the door. No other file here imports the game      |
| `kit.ts`                           | `Scene`, `Stage` (what a scene can do), `play`, `twice`               |
| `ifs.ts`                           | What the game would answer if something were so too, one at a time    |
| `round.ts`                         | `Round`: the whole game round the room of a scene, with its days      |
| `print.ts`, `snap.ts`              | What is in a fingerprint, and the walk through all that is alive      |
| `compare.ts`                       | The first moment and the first field that differ. Runs in plain Node. |
| `all.ts`                           | Every scene, by hand                                                  |
| `road/` `water/` `law/` `indoors/` | The four lists                                                        |
| `example.ts`                       | The scene to copy                                                     |
| `play.mjs`                         | Plays scenes from the command line                                    |
| `cost.mjs`, [`cost.md`](cost.md)   | Measures what a scene costs, and what came out                        |
| [`long.md`](long.md)               | The long evening, the bots, and what is always so in every scene      |

## Play them

In `games/crime-or-die`:

```sh
node --max-semi-space-size=64 src/scenes/play.mjs --twice        # all, and again from the last to the first
node --max-semi-space-size=64 src/scenes/play.mjs --twice road   # only names that begin with this
node --max-semi-space-size=64 src/scenes/play.mjs --out films    # keeps each film as a file in that folder
node --max-semi-space-size=64 src/scenes/play.mjs --part 1/2     # half of them, for two processes side by side
```

The flag gives short-lived memory more room, so less time goes to cleaning up. `scenes*.test.ts` play only the example, so
the usual tests do not get slower with every scene.

## Write a scene

1. Copy `example.ts` into the folder of your list, one file for each feature, and add it to the `index.ts` there.
2. Name it after its list and what happens: `road/crash`.
3. Take what you need of the game from the door that `play` gets: `play(on, { speedOf })`. Import only types from `../door`.
4. Play it with `--twice`. It has to say "the same".

What makes a good one:

- **5 to 10 seconds and 2 pages,** 15 seconds at most. It costs 3 seconds before it begins, as much as 28 seconds of the game. So
  what belongs together goes in one scene: [what a scene costs](cost.md).
- **Start at the spot.** `from` says where everybody begins, `on.put` moves somebody. Do not walk there.
- **Let player 1 do it.** What a guest does goes over the wire. Player 0 is on the device that runs the city.
- **Say what has to happen,** with `on.sure`, `on.until` and `on.does`. A scene in which nothing happens is always the same.
- **Reach what it is about.** A rule that the scene does not use can change, and nobody sees it: driving straight on says
  nothing about steering. Change a number of that rule for a moment, and look whether the fingerprint changes.
- **A rule with many conditions** can be asked without playing each of them: `ifs` and `when` in `ifs.ts` say what the game answers if
  something were so too, and put it back. No time passes. Only for what the game answers, and never in the place of doing it once.
- **Use a map that is there.** Making one takes about two seconds. Worlds that only differ in traffic, people, the hour or the
  weather have the same one. `{ ...PLAIN, ...EMPTY }` is the quickest to play, and its films are the smallest.
- **A scene begins cold, as a session does.** The game works out many things only where somebody comes, and keeps them for the
  city: the boats round an island, who works where, the ways through a station. So every scene has a copy of its city in which
  nobody did that yet. That takes two to three seconds.
- **`warm: true` is the exception.** Then the scene is in a city where others were played before, with all boats and everybody at
  work there from the beginning. It is about two seconds quicker, but nobody guards then how and when the game does it. Only for a
  scene that has nothing to do with it, and never for one with boats, the harbour or a station.
- **Let time pass with `on.run`.** `on.room.run`, `on.room.lose` and `on.room.dawn` count too. So do `ownerAway` and `guestReloads` of the
  door: the owner of the room is away for a moment, and a guest loads the page again.
- No dice of your own, no clock, and nothing outside of `play` that changes: every scene has to be the same in any order.

### When a scene needs the whole game

The room of a scene has the city and the pages, but not `room/game.ts`. So there is no day, no quota, no garage, nobody who wants a
car, no jobs of today, and nothing that somebody can ask the whole room for. `Round` in `round.ts` puts the real game round it: from
then on every step of the city goes through `game.tick`.

```ts
const round = new Round(on, door, "roam"); // or "quota": with days
round.asks(1, { type: "job", id, what: "join" }); // as a tap on their screen, through `game.action`
round.refuses("a job far from who has it", 1, { type: "job", id, what: "join" });
round.begins(0); // "quota": everybody votes, and it is morning
round.loads(); // into a save and out of it again, with the head
```

- **Use it** for a rule of `room/game.ts` or `room/run.ts`, and for state that only the game sets, such as the quota of a job or what
  a race pays. **Otherwise not:** it also hides cars that somebody wants and gives everybody a list of their own.
- **State that you set by hand has to be one that a session can reach.** With `Round` the game gets there by itself.
- What it knows is in the fingerprint under `host.round`. What the town on a page hears of the head goes through the same function as in
  `room/page.ts`. The rest of that file no scene plays: it has `room/headpage.test.ts`.

## Keep the door

- **Code moves:** change the path in `door.ts` or `shape.ts`. The name stays, and no scene changes. The base has its own door, with
  the old path and the same name.
- **State moves to another object:** say so in `MOVED` in `shape.ts`, with where it is now and where it was, such as
  `{ "systems.races": "races" }`. Then the fingerprint, and everything in it that knows this state, has it under its old name.
  It can come out of a map by its key and out of a list by its number. After the merge that line stays: the next pull request
  compares with this one.
  - It never hides anything: **every step of the way to the old place has to be free.** No field, also not an empty one, nothing
    that the door works out, nothing that is left out, and nothing that another rule put there. Otherwise the scene stops.
  - So `"races"` and `"old.races"` are fine when there is no `races` and no `old` any more. State that moved out of a thing that
    is still there goes back into it with a `!` behind the name of that thing: `{ "systems.oil": "spills!.oil" }`.
  - **Use the `!` only when a thing was cut in two** and the other half still stands where it stood, as the oil out of `spills`, **or when
    a field got another name,** as `"systems.ragdolls.steps": "dolls!.tick"`. The scene stops when the name is taken in there. It also
    stops when the thing is not there, or is not written out at that place: what goes into it would be seen by nobody. Does the other
    half move too, as `"systems.ships": "spills"`, or the thing that has the field? Then that rule comes first.
  - A rule that found nothing in all scenes makes `play.mjs` fail, also with `--out`. Then the path is wrong, or it can go.
- **There is something new that is still empty in every scene:** leave it out only as long as it is empty, as `isUncut` in `shape.ts` does. So no
  scene changes, and it is in the fingerprint as soon as anything happens with it. A test has to show both.
- **There is a new field that is only a memo:** add it to group 3 of `WITHOUT`. That needs a reviewer who agrees, because from
  then on nobody guards it. A field that does say something about the game is a difference, and that is right.
- **There is a new map or set in which the game only looks things up:** add it to `UNORDERED`. Without that its order counts too.
- What is left out on the pull request but not on the base is a difference as well. So nobody can hide something by accident.
- **A new scene needs something new of the game:** add it to the part of your own list in `door.ts`. The base cannot play that
  scene, so the comparison calls it "new" once. **New means: not compared.**
- **A scene that is there already needs something new,** or reaches into something that moves, such as `on.town.police.units`: do
  it in two pull requests. First only a function in the door. After the merge the scene uses it, and then the code can move. In
  one pull request it is red: the door of the base lacks that function, so the scene cannot be compared any more.
- **A pull request that moves code should not change a scene.** When it must, its text says why.
- Never take a name off the door while a scene, or the kit, uses it.
- **Nobody but the door takes something from `shape.ts`.** And a third file that imports the game gets its name in `doorfiles.mjs` first:
  without that the base would play with the one of the pull request.

## What is in a fingerprint

**Everything that the town, the players and the pages hold,** also private fields and what somebody adds later. `snap.ts`
walks through all of it. So nobody has to think of a field, but what is left out has a name: `WITHOUT`, `MAP` and `THINGS` in
`shape.ts`. In this order, so the first difference is close to the cause:

| Part      | What                                                                                                                    |
| --------- | ----------------------------------------------------------------------------------------------------------------------- |
| `step`    | How many steps it is from the beginning, 60 a second                                                                    |
| `city`    | The code of the map                                                                                                     |
| `save`    | `live.save()`                                                                                                           |
| `town`    | Of the host. In `things`: cars, trailers, traffic and walkers. Then every part: police and their calls, fires, jobs, …  |
| `guests`  | Everybody as the host knows them: money, wounds, timers, what it told them                                              |
| `host`    | The rest of `LiveCity`: its clock, what is gone, wishes and deals, the numbers it gave to things                        |
| `players` | Everybody as their own page has them, with the shops around them and who is in there, and all that their buttons say    |
| `says`    | What each page sent: its reports in full, and one number for each other part                                            |
| `hears`   | Each delivery with its step, its moment and its events. One number for each part of the messages, and one for its bytes |
| `sees`    | The town that each page shows                                                                                           |
| `pages`   | The clock of each page, and where it has the others                                                                     |

- **No number is rounded.** They are the same twice, in one process and in two, with the same version of Node.
- **Everything is written out once.** Where it is met again there is only which one it is: `@car 12`, `@inside 0:131:0`, or the
  place where it is written out, such as `@town.police.files.0.1`. So two things that look alike are never mixed up.
  Only up to four numbers together, such as a colour or a spot, are a value: those are written out every time.
- What JSON does not know has a sign too: `#NaN`, `#Infinity`, `#-0`. A text that begins with `@`, `#` or `'` gets a `'` in front.
- **The order of a list, a map or a set counts,** but not where the game only looks things up (`UNORDERED`).
- Weak maps and weak sets are asked about everything else that is in the fingerprint.
- More than 64 numbers in a row are one: `#7279 numbers 10grdwxou5d`. It changes with every one of them, but it does not say which.
- Bytes are in it as numbers. Something else that the walk cannot look into, such as a generator, stops the scene and says so.
  It cannot see JavaScript's own `#private` fields. The game has none, and a test says when it gets one.
- It only looks. No getter and no method of the game runs but `live.save()`, `actionsOf` and `readNear`, and a test says that
  this changes nothing.

**What is knowingly not in it:**

| Not in it                                                                                                | Why                                                                                                                   |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| The map, and what somebody worked out from it and keeps: roads, walls, rooms, what stands round a player | It follows from `city` and from what is gone (`town.stands.taken`). Other towns of that city share it, so it can grow |
| Which way the traffic goes on a street, trams' timetables, where the ferries sail                        | The same. Where everything is now is in it                                                                            |
| Each setting of the world                                                                                | They are one number together, `host.settings`                                                                         |
| State inside a function: the cards on their way over a table, and how far a search for a throw is        | Nobody can look in there. It lives in `packages/cards` and `packages/wheels`. The result is in it                     |
| What a weak map knows of something that is nowhere else in the fingerprint                               | Nobody can list a weak map                                                                                            |
| What happens and is over between two seconds                                                             | Unless it leaves something behind. Events, reports and messages are all in it                                         |
| What is drawn and what sounds                                                                            | Parts L6 and L7                                                                                                       |

What a scene is about can live in a function, or behind a key that nobody else has. Then the scene has to reach what it
**causes**: play the hand to its end, wait until the ball lies still, let somebody call the police.

### Memos

Moving code may change **when** something is worked out, and that is no difference. So a memo of a pure calculation is left out
(group 3 of `WITHOUT`): whoever asks sooner gets the same. A test runs every getter of everything alive, and then the
fingerprint has to be the same.

| Of            | What it keeps                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------- |
| The town      | Marinas, and who has a job to give today                                                          |
| What stands   | Walls, things and shops by block, furnished rooms, what is broken in a shop that is open          |
| Each player   | What stands round them (`Nearby`). The spot where they last looked is in it, and that decides it  |
| The ground    | Where it is wet, by the metre, and how many other lands it counted. Holes in piers are in it      |
| The sea       | `Sea.shelter`: the shores by square, and how much of a wave is left at 20,000 spots               |
| Shops         | In `Inside`: the pieces, what is left of them and what burned                                     |
| Police, hoses | Shops as floors to walk on, safehouses, police stations, the ends of bridges                      |
| Fire          | What can burn in a shop, and what is next to what                                                 |
| Traffic       | Zones, rings of pavement, the ways of trams and buses, carts, stops, roads to work out ahead      |
| Finds         | What lies in a part of the city, before anybody took it                                           |
| Stations      | Which spot is where, and the way to every exit. How far they are with it, and all of it, is in it |
| Jobs of today | The streets and the coffee shops, to pick a place from                                            |

**The question for a new line there:** does the game read it to decide something, in an order or at a moment that a scene can see?
Then it is no memo, whatever it looks like. These are in the fingerprint:

- **A station:** how many spots they know, where you can go from each, and every exit with its way, in their order. Its people
  only come when that is done, and then it says where they go.
- **What just broke in a shop** and its people did not notice (`news`). It is kept in two steps, and the first depends on who
  looked, so the door works it out.
- **`Callers.casts`:** the first time that a shop is looked at nobody goes in or out. And `Callers.free`: which doors have a way
  in, as it was when somebody asked.
- **When the next lorry can turn in** at a gate of the harbour (`busy`). The rest of such a yard is a memo.
- **Which roads and blocks are near,** because the traffic throws dice over those lists. And where everything was when the traffic
  last looked round: who of two is hit first depends on that.
- **The ramps and the decks of ships** of this step, the doors for a hose, and the dolls that wait to be used again.
- **Berths, docks, doors by the water and where boats can sail:** only once a pier has a hole or a piece of it floats around.
  Until then everybody gets the same answer, and after that it counts who asked already.
- **The cars of a ferry line,** from the moment that there are some.

- **What is worked out for the city where somebody comes:** the islands and the squares that still wait (`pending`), and all boats,
  tractors, machines and people at work of the others, in the order they were made. The game goes through the boats in that order,
  for instance when oil burns.

What is one number (the settings, the spots of a station, and each kind of the harbour: `machines`, `crew`, `hauls`, `ways`) says that
it differs, but not where. The order in which the fields of a thing were written never counts, and the order of a list always does.

One thing is not as in a session: there every device has a city of its own, and in a scene the host and all pages have one
together (`TestRoom`). So when one of them works something out, it is there for all.

**A connection that breaks** is a short copy of the runtime (`ownerAway` and `guestReloads` in the door, `lose` and `reload` in
`TestRoom`). What it leaves out:

- `ownerAway` is a link that is lost: the city is held, and goes on. When the owner only looks at another tab, a session does something
  else: no whole game again, no new epoch, and no page forgets a thing.
- All pages get the whole game in the same step. In a session the owner has it at once and the guests one after the other, and a guest says
  nothing until it is there.
- The door hands the list of what is gone to the mirror itself. `area`, `areaReset` and `cache.apply` in `room/game.ts` and `missed` in
  `room/page.ts` do not play.
- Nor does what `room/page.ts` does with a first message: the clothes from the head, the choice of where they come in, and the others.
- A test page is in the city and takes in its first message in the same call. So nobody sees here that a page says nothing about their guns
  until the town did: `room/pagesays.test.ts` does.
- In `lose` the town still has the last controls that were on their way, for the whole break. **So `lose` needs a `Round`:** that knows
  that whoever is away says nothing new. Without one the scene stops. `guestReloads` does not need one for that.

And one thing the kit adds: before every picture the live page (`draw/view.ts`) tells its player how the road holds and how high the
waves are. A test page does not, so the kit does it (`skyOf`), in the order of the live page: a player moves in the weather of the
picture before, and a page has another weather once it heard of that. `on.weather("snow")` changes it halfway through a scene.

Lanes have a number that depends on which one was asked for first. In the fingerprint they are called by their road.

## Compare two sides

`compareAll(base, head)` in `compare.ts` gives a verdict for every scene, `tell` makes a line of it, and `isFine` says whether
it may go in. `fromLines` reads the file of a film.

| Verdict   | When                                                                                                 | Fine |
| --------- | ---------------------------------------------------------------------------------------------------- | ---- |
| `same`    | Every fingerprint is the same                                                                        | Yes  |
| `new`     | The scene itself asked the door of the base for something that is not there. It was **not compared** | Yes  |
| `differs` | With the moment, the first field, and what it was and is                                             | No   |
| `broken`  | It stops halfway, on the base or on the pull request                                                 | No   |
| `missing` | One side did not play it                                                                             | No   |

### What the job on CI does

`scripts/scenes-compare.mjs` does it, in the job `the same as its base` of `crime-or-die.yml`. Its first lines say how to run it on
your own machine. When it runs and when it is red: [docs/testing.md](../../../../docs/testing.md).

- **The base plays the scenes of the pull request through its own door:** its own `door.ts` and `shape.ts`, and everything else in this
  folder from the pull request. Always both: with the `shape.ts` of the pull request, what that leaves out would be gone on both sides. A base without a door gets the one of the pull request, and the log says so.
- **Each side plays in two fresh processes** that share the scenes (`--part 1/2`), both with the same version of Node.
- **The base plays from the first scene to the last, the pull request from the last to the first.** When A sets something that B
  reads, B differs. `--twice` and `twice()` can miss that: in one process B runs after A both times.
- **When something differs, or is new, the pull request plays once more in the order of the base.** That counts for every scene, also
  for one that was the same the first time. Then the log says which it is:
  - `DIFFERENT`: the code changed the game. With the second and the field.
  - `DEPENDS ON THE SCENES BEFORE IT`: a scene leaves something behind for another one. Look for what they share.
- **Only scenes in the same process are checked against each other.** The two processes take turns: the first scene of `ALL` goes to
  one, the second to the other. So two scenes next to each other are never in the same one, and a leak between them does not show.
- **"New" is not red,** also not on a branch that only moves code. It is a warning, because that scene was not compared. It is only
  for a scene that the base does not have.
- **A scene that the base has stays in the comparison.** It is red when it is gone or has another name (`REMOVED`), and when it now
  needs something that the door of the base lacks (`NOT COMPARED`).
- No scenes at all on a side is red, and so is a process that does not come to a good end, on both sides. The extra play has to
  play the same scenes as the first one.
- **Two scenes may not have the same file:** `road/a-b` and `road/a/b` would. Then nothing is played.
- Films of the base that were kept only count when they are of the same commit, scenes, version of Node and number of processes, and
  when nothing of them was cut off.
- When only a number of the harbour or a station differs, the log does not say which machine or spot it is.

### A pull request that changes the lock itself

A pull request brings its own scenes, kit and script. So it could change what "the same" means, and the job cannot judge that. It
says **`THE LOCK ITSELF CHANGED`** as the first thing, with the files: the workflow, `scripts/scenes-compare*`, and all in this
folder but the scenes in the four lists. So `door.ts`, `shape.ts` and every `index.ts` count too. And in the lists everything that is no `.ts` and
no `.md`: an import of `./chase` takes a `chase.mjs` before `chase.ts`. So does a scene with another file beside it that goes by the same name.

**Then a green job is not enough. Whoever reviews it reads the changes in those files by hand,** and is told so.

Nearly every move changes a path in one of those first two. For that there is only a quiet line: **`door.ts: only import paths changed`**. It
says that when all `import … from` and `export … from` together still give exactly the same names, and nothing else in the file
changed. A new name, `WITHOUT`, `MOVED`, `UNORDERED`, code, or a comment: that is the lock.

**`scene changed: road/crash`** stands right under that warning, or at the top when there is none: one for every file with scenes that was there
and changed. A scene plays the same on both sides, so when it does less than before, nothing differs. So whoever reviews it looks at those by
hand as well.
