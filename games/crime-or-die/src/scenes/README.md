# Scenes

A scene is a few players in a real room for 5 to 15 seconds of the game. The kit takes a fingerprint of every second and one
at the very end. The scenes of a pull request are played on that pull request and on its base. Code that only moved gives the
same fingerprints.

| File                               | What                                                                  |
| ---------------------------------- | --------------------------------------------------------------------- |
| `door.ts`                          | The only file that imports the game                                   |
| `kit.ts`                           | `Scene`, `Stage` (what a scene can do), `play`, `twice`               |
| `print.ts`, `snap.ts`              | What is in a fingerprint, and the walk through all that is alive      |
| `compare.ts`                       | The first moment and the first field that differ. Runs in plain Node. |
| `all.ts`                           | Every scene, by hand                                                  |
| `road/` `water/` `law/` `indoors/` | The four lists                                                        |
| `example.ts`                       | The scene to copy                                                     |
| `play.mjs`                         | Plays scenes from the command line                                    |

## Play them

In `games/crime-or-die`:

```sh
node --max-semi-space-size=64 src/scenes/play.mjs --twice        # all, and again from the last to the first
node --max-semi-space-size=64 src/scenes/play.mjs --twice road   # only names that begin with this
node --max-semi-space-size=64 src/scenes/play.mjs --out films    # keeps each film as a file in that folder
```

The flag gives short-lived memory more room, so less time goes to cleaning up. `scenes.test.ts` plays only the example, so
the usual tests do not get slower with every scene.

## Write a scene

1. Copy `example.ts` into the folder of your list, one file for each feature, and add it to the `index.ts` there.
2. Name it after its list and what happens: `road/crash`.
3. Take what you need of the game from the door that `play` gets: `play(on, { speedOf })`. Import only types from `../door`.
4. Play it with `--twice`. It has to say "the same".

What makes a good one:

- **Start at the spot.** `from` says where everybody begins, `on.put` moves somebody. Do not walk there.
- **Let player 1 do it.** What a guest does goes over the wire. Player 0 is on the device that runs the city.
- **Say what has to happen,** with `on.sure`, `on.until` and `on.does`. A scene in which nothing happens is always the same.
- **Reach what it is about.** A rule that the scene does not use can change, and nobody sees it: driving straight on says
  nothing about steering. Change a number of that rule for a moment, and look whether the fingerprint changes.
- **Use a city that is there.** Making one takes longer than playing the scene. Worlds that only differ in traffic, people,
  the hour or the weather share one. `{ ...PLAIN, ...EMPTY }` is the quickest, and its films are the smallest.
- **A station needs `fresh: true`.** The game works out the ways through a station bit by bit, and keeps them for the city. In
  the next scene there its people would come sooner. With `fresh` a scene has a city of its own. That takes about two and a
  half seconds more, so only use it when `--twice` says "DIFFERENT" without it.
- **Let time pass with `on.run`.** `on.room.run`, `on.room.lose` and `on.room.dawn` count too.
- No dice of your own, no clock, and nothing outside of `play` that changes: every scene has to be the same in any order.

## Keep the door

- **Code moves:** change the path in `door.ts`. The name stays, and no scene changes. The base has its own door, with
  the old path and the same name.
- **State moves to another object:** say so in `MOVED`, with where it is now and where it was, such as
  `{ "systems.races": "races" }`. Then the fingerprint has it under its old name. After the merge that line stays: the next
  pull request compares with this one.
- **There is a new field that says nothing about the game,** such as something worked out once and kept: give it `null` in
  `MOVED`. A field that does say something is a difference, and that is right.
- **A scene needs something new of the game:** add it to the part of your own list in `door.ts`. The base cannot play that
  scene, so the comparison calls it "new" once. **New means: not compared.**
- **A scene reaches into something that moves,** such as `on.town.police.units`: do it in two pull requests. First a
  function in the door, and the scene uses it. After the merge, the move.
- Never take a name off the door while a scene, or the kit, uses it.

## What is in a fingerprint

**Everything that the town, the players and the pages hold,** also private fields and what somebody adds later. `snap.ts`
walks through all of it. So nobody has to think of a field, but what is left out has a name: `WITHOUT` and `named` in
`door.ts`. In this order, so the first difference is close to the cause:

| Part      | What                                                                                                                    |
| --------- | ----------------------------------------------------------------------------------------------------------------------- |
| `step`    | How many steps it is from the beginning, 60 a second                                                                    |
| `city`    | The code of the map                                                                                                     |
| `save`    | `live.save()`                                                                                                           |
| `town`    | Of the host: cars, trailers, traffic and walkers, and then every part: police and their calls, fires, casinos, jobs, …  |
| `guests`  | Everybody as the host knows them: money, wounds, timers, what it told them                                              |
| `host`    | The rest of `LiveCity`: its clock, what is gone, wishes and deals, the numbers it gave to things                        |
| `players` | Everybody as their own page has them, with the shops around them and who is in there, and what their buttons say        |
| `says`    | What each page sent: its reports in full, and one number for each other part                                            |
| `hears`   | Each delivery with its step, its moment and its events. One number for each part of the messages, and one for its bytes |
| `sees`    | The town that each page shows                                                                                           |
| `pages`   | The clock of each page, and where it has the others                                                                     |

- **No number is rounded.** They are the same twice, in one process and in two, with the same version of Node.
- Something that has a place of its own (a car, a walker, a shop) is written out there, and has only its name elsewhere.
  `(seen)`: this very thing is in the fingerprint already, a bit earlier.
- It only looks. No getter and no method of the game runs but `live.save()`, `actionsOf` and `readNear`, and a test says that
  this changes nothing.

**What is knowingly not in it:**

| Not in it                                                                                                | Why                                                                                                                   |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| The map, and what somebody worked out from it and keeps: roads, walls, rooms, what stands round a player | It follows from `city` and from what is gone (`town.stands.taken`). Other towns of that city share it, so it can grow |
| Which way the traffic goes on a street, trams' timetables, where the ferries sail                        | The same. Where everything is now is in it                                                                            |
| The settings of the world                                                                                | A scene gives them. What they do is in it, such as `town.flow.hour` and `town.grip`                                   |
| State inside a function: the cards on their way over a table, and how far a search for a throw is        | Nobody can look in there. It lives in `packages/cards` and `packages/wheels`. The result is in it                     |
| What a weak map knows of something without a name, such as a stain                                       | Nobody can list a weak map. What it knows of cars, walkers, traffic and players is in it                              |
| What happens and is over between two seconds                                                             | Unless it leaves something behind. Events, reports and messages are all in it                                         |
| What is drawn and what sounds                                                                            | Parts L6 and L7                                                                                                       |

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

### What the job on CI has to do (part L2)

- **The base plays the scenes of the pull request through its own door:** its own `door.ts`, and everything else in this
  folder from the pull request.
- **A base without a door** (from before this folder was there) has to get one on purpose. Do not let it look like "new".
  Try the job once with a real older door, and not only with one that is the same.
- **Play the two orders in two fresh processes:** `play.mjs --out a` and `play.mjs --reverse --out b`. `--twice` and `twice()`
  play A B and then B A in one process. When A sets something that B reads, both times B runs after A, so they say "the same".
- With `--out` a scene that stops is no error of `play.mjs`: the verdict says it.
- Both sides need the same version of Node.
- Decide what "new" means on a branch that only moves code: that scene was not compared.
