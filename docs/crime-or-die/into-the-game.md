# Crime or Die: into the game (chunk 4)

The map generator becomes a game you can play together. This page is the plan and, as parts get
built, how they work. The chunk is one of those in [map-generator.md](map-generator.md).

## Slices

| #   | Slice         | What you get                                                                                                    | State |
| --- | ------------- | --------------------------------------------------------------------------------------------------------------- | ----- |
| 4A  | Level file    | Save a map as a file that never changes, and open it again on the map page and from the command line            | Built |
| 4B  | Together      | A lobby with a code. 1 to 8 players walk, drive, steal and crash in one city, each on their own phone or laptop | Busy  |
| 4C  | Keep the city | The owner's device saves the city with its level file, and you go on later                                      | Later |
| 4D  | Phone speed   | Measured on real phones, then made faster where it hurts                                                        | Later |

After this chunk come the rules of the [design](README.md): the day, banking and the quota, police,
weapons. They need a city you can be in together first.

The game is only in PR previews and in `next dev`, at `/crime-or-die/`. It is not in the catalog, so a
release does not have it.

## Who works out what

One device cannot move everybody: a guest would feel every turn of the wheel a tenth of a second late.
So the work is split.

| Who                   | Works out                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| Every player's device | Their own character and the car they drive, against walls and against what they see                     |
| The owner's device    | The town: traffic, people, loose cars, fire, explosions, money. In a worker, apart from the picture     |
| Nobody, it is known   | What follows from the map and the clock: lights, trams far away, boats, tractors, cranes, planes, shops |

- The owner's own page is a player like all others. It talks to the worker the same way.
- It trusts the players, as the other games do: only friends with the code get in
  ([limitations.md](../limitations.md)).
- The map page keeps working as it was: there the town and the one player are in the same page.

```
 player's page                                    owner's worker
 Player: walk, drive, bump   -- pose, reports --> Town: traffic, people, loose cars, money
 Mirror: a Town that follows <-- what is near --- one message per player, 15 a second
```

## The parts

| Part                  | Job                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------- |
| `play/nearby.ts`      | What stands round one spot: walls, parked cars, small things, fences, railings                      |
| `play/town.ts`        | Everything loose or alive that belongs to nobody. Knows a list of guests, no screen, no keys        |
| `play/player.ts`      | One character: walk, climb, swim, fall, drive, get in and out                                       |
| `play/indoors.ts`     | Shops, malls, hotels and food carts for one character                                               |
| `play/world.ts`       | A town and one player together, for the map page and the tests                                      |
| `room/wire.ts`        | Poses, reports and what is near, as small as possible                                               |
| `room/mirror.ts`      | A town on a player's page. It follows the messages, and acts at once on what the player touches     |
| `room/game.ts`        | The definition for `@games/realtime`: fixed owner, late joiners, a `world`                          |
| `level/`              | The level file                                                                                      |
| `near` in the runtime | CORE. One message of its own for every seat with each snapshot, because nobody needs the whole city |

## Rules of the wire

- **Pose.** 30 times a second: where you are, how fast, and the state of the car you drive. The newest
  one counts.
- **Reports.** What you did to the town: hit a car, knocked somebody over, broke a lamp, got in, got out,
  bought something. They have numbers and go along with every pose until the owner's device has said which
  number it has. So nothing is lost, and nothing happens twice.
- **Near.** What is close to you, the closest first, at most about 2 KB. Cars and people you did not see
  before come with their looks for the first half second, and again every few seconds.
- **At once.** What you touch moves at once on your screen. A moment later the owner's version takes over,
  without a jump.
- **Moved by the town.** An explosion, a teleport: the owner's device says so with a number, and your device
  starts from there.
- **The clock.** Everybody's town runs on the ticks of the owner's device, shown a bit over a tenth of a
  second late, so lights and trams are the same for all.

## Level file

- A `.codmap` file: a header, then the whole city, compressed. 2.6 MB for the default map.
- Exact: open it and the map code is the same as when it was saved.
- It names what it uses (buildings, things, zones) instead of only numbering it, so a later version with
  more buildings still opens it.
- It fixes land, hills, roads, buildings, their designs, transit and everything with a place of its own.
  Lamps, parked cars, what is in a shop and which alley has rubbish are worked out from the seed when you
  look. Those can still change with a new version of the game.
- On the map page: the menu "Share or save", then "Save as level" or "Open level". Regenerate, a preset or
  going back leaves an open level. A changed setting waits for Regenerate, as always.
- On the command line: `level save city`, `level info city.codmap`, and `--level city.codmap` for `shot`,
  `tour`, `places`, `info` and `score`.

How it works, in `games/crime-or-die/src/level`:

| Topic        | How                                                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The file     | `CODMAP`, one byte with the version of the format, then gzip: the length of the header, the header as JSON, all lists of numbers                                                                  |
| The header   | Name, version of the generator, map code, settings by full name, the lists of names, and the city with a note in the place of every list of numbers                                               |
| Small        | All x's together and all y's together, each as the difference with the one before, the low bytes first (`numbers.ts`). It finds out by itself how many numbers belong together                    |
| Names        | 13 lists, such as `DESIGNS`, `SPOT` and `ZONES` (`names.ts`). When a list has another order now, the numbers change with it. A name that is gone gives a message, but only when the level uses it |
| Safe to open | Never more than 256 MB unpacked, no memory for what is not there, and nothing may point past the end of a list (`check.ts`). The map code has to match. A wrong file gives a message for a player |
| Saved again  | A level of an older version keeps its own lists, its map code and the version of its generator                                                                                                    |
| Measured     | On a fast desktop (2026-12-24): 2.58 MB for the default map, saved in 0.2 s and opened in 0.08 s. The biggest preset takes 6.5 MB and 0.15 s. Not measured on a phone yet                         |

When you change the map maker:

| What you change               | What to do for levels                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| A new building, thing or zone | Nothing. In any place in its list. Renaming or removing one breaks the levels that use it                                                  |
| A new field in `City`         | It is saved by itself. A level from before does not have it, so fill it in after opening (`read` in `level.ts`)                            |
| A new list of names           | Add it to `names.ts`: to the lists, and to every place in the city that has its numbers                                                    |
| The way the numbers lie       | That is another format: raise `FORMAT`, and keep reading the old one. `format.test.ts` holds a file of version 1 that has to open for ever |

A page that reloads forgets its level: the address holds settings, not a map. Open the file again.
