# Scenes

A scene is a few players in a real room for 5 to 15 seconds of the game. The kit takes a fingerprint of every second. The
scenes of a pull request are played on that pull request and on its base. Code that only moved gives the same fingerprints.

| File                               | What                                                                  |
| ---------------------------------- | --------------------------------------------------------------------- |
| `door.ts`                          | The only file that imports the game                                   |
| `kit.ts`                           | `Scene`, `Stage` (what a scene can do), `play`, `twice`               |
| `print.ts`                         | What is in a fingerprint                                              |
| `compare.ts`                       | The first second and the first field that differ. Runs in plain Node. |
| `all.ts`                           | Every scene, by hand                                                  |
| `road/` `water/` `law/` `indoors/` | The four lists                                                        |
| `example.ts`                       | The scene to copy                                                     |
| `play.mjs`                         | Plays scenes from the command line                                    |

## Play them

In `games/crime-or-die`:

```sh
node --max-semi-space-size=64 src/scenes/play.mjs --twice         # all, and again from the last to the first
node --max-semi-space-size=64 src/scenes/play.mjs --twice road    # only names that begin with this
node --max-semi-space-size=64 src/scenes/play.mjs --out now.json  # keeps the films
```

The flag gives short-lived memory more room, so less time goes to cleaning up. `scenes.test.ts` plays only the example, so
the usual tests do not get slower with every scene.

## Write a scene

1. Copy `example.ts` into the folder of your list, one file for each feature, and add it to the `index.ts` there.
2. Name it after its list and what happens: `road/crash`.
3. Import from `../door`, `../kit` and nothing else of the game.
4. Play it with `--twice`. It has to say "the same".

What makes a good one:

- **Start at the spot.** `from` says where everybody begins, `on.put` moves somebody. Do not walk there.
- **Let player 1 do it.** What a guest does goes over the wire. Player 0 is on the device that runs the city.
- **Say what has to happen,** with `on.sure`, `on.until` and `on.does`. A scene in which nothing happens is always the same.
- **Reach what it is about.** A rule that the scene does not use can change, and nobody sees it: driving straight on says
  nothing about steering. Change a number of that rule for a moment, and look whether the fingerprint changes.
- **Use a city that is there.** Making one takes longer than playing the scene. Worlds that only differ in traffic, people,
  the hour or the weather share one. `{ ...PLAIN, ...EMPTY }` is the quickest.
- **Let time pass with `on.run`.** `on.room.run`, `on.room.lose` and `on.room.dawn` count too.
- No dice of your own, no clock, and nothing outside of `play` that changes: every scene has to be the same in any order.

## Keep the door

- **Code moves:** change the path in `door.ts`. The name stays, and no scene changes. The base has its own door, with
  the old path and the same name.
- **A field moves** that the fingerprint reads: change `playerOn` or `thingsIn`, so they give the same shape as before.
- **A scene needs something new of the game:** add it to the part of your own list in `door.ts`. Then the base cannot play
  that scene, and the comparison calls it "new" once. Add a function and not a number: without a function the base stops,
  and without a number it plays on and looks different.
- **A scene reaches into something that moves,** such as `on.town.police.units`: do it in two pull requests. First a
  function in the door, and the scene uses it. After the merge, the move. In one pull request the base has no such function,
  and nothing would be compared.
- Never take a name off the door while a scene, or the kit, uses it.

## What is in a fingerprint

In this order, so the first difference is close to the cause:

| Part      | What                                                                                                         |
| --------- | ------------------------------------------------------------------------------------------------------------ |
| `city`    | The code of the map                                                                                          |
| `save`    | `live.save()`, with everybody's money, health and guns                                                       |
| `town`    | Loose cars, trailers, traffic and everybody who walks, in the order the town has them                        |
| `players` | Everybody as their own page has them, and what their buttons say                                             |
| `hears`   | For each page: its events, one number for each part of its messages, and one for the bytes as they travelled |
| `sees`    | The cars, the traffic and the walkers that each page shows                                                   |

Numbers are rounded to a tenth of a millimetre. A fingerprint only looks: it changes nothing in the game.

## Compare two sides

```sh
# On the base: its own door, and everything else in this folder from the pull request.
node --max-semi-space-size=64 src/scenes/play.mjs --out base.json
# On the pull request. In the other order, so a scene that leaves something behind shows up as well.
node --max-semi-space-size=64 src/scenes/play.mjs --reverse --out head.json
```

`compareAll(base, head)` in `compare.ts` gives a verdict for every scene, and `tell` makes a line of it: `same`, `differs`,
`new` (the door of the base lacks something) or `broken` (it stops on the pull request). With `--out` a scene that stops is
no error of `play.mjs`: the verdict says it. Both sides need the same version of Node.
