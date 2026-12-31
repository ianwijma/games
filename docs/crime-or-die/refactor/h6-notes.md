# Notes for part H6: piers and boats

Made by part H2 while it waited. **On a scratch branch: never merge this.** Line numbers are those of `play/town.ts` in `450966d1`, the head
of #428. H5 goes in before H6, so they will be others by then.

## The two plans

Both were tried in memory with `moved` of `part-out.mjs`, on top of #428: they work. Nothing was written, and `--verify` did not run.

|           | `play/town/piers.ts`                                                                                                                             | `play/town/boats.ts`                                                                                                                      |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `names`   | `isSturdy` `splinter` `hangsLoose` `castsOff` `isAfloat` `slips` `comesOff` `goesAdrift` `liesOn` `ploughs` `trample`                              | `goesUnder` `berth` `waterDoors` `docks` `mooringNear` `boatsNear` `marinas` `berthAt` `drifts` `moors` `sails`                             |
| `outside` | After H5: `PLOUGHS` `Spot`. That is what the plan says and **was not tried**. Before H5 it was `SMASHED` `PLOUGHS` `clamp` `Spot`, and that works | `TOWERS` `SOFT` `OVER`                                                                                                                    |
| `named`   |                                                                                                                                                  | `drifts: "driftsOff"`                                                                                                                     |
| `takes`   | `trample: ["cart", "vx", "vy", "by"]`                                                                                                            | `berthAt: ["marina", "x", "y"]`                                                                                                           |
| `hidden`  | `castsOff` `liesOn`: private, and only called in here                                                                                            | None. `docks` is private, but the class itself calls it                                                                                   |

- Visible after it, as read by hand: `sturdy` `rafted` `byWater` `havens` `ploughs`. The proof says it for sure.
- All fields stay where they are: `sturdy` `rafted` `berths` `byWater` `havens` `moored`.

## What runs on a guest's page

`World` calls `sails`, `drifts`, `berthAt` and `isAfloat` on its own town, so on a page too. There these go another way:

| Method                                                        | Replaced by           | Called from inside what moves                               |
| ------------------------------------------------------------- | --------------------- | ----------------------------------------------------------- |
| `splinter`                                                    | `Mirror`              | `ploughs`                                                   |
| `hangsLoose`                                                  | `Mirror`              | `splinter`                                                  |
| `comesOff`                                                    | `Mirror`              | `splinter`                                                  |
| `slips`                                                       | `OpenTown`            | `castsOff`                                                  |
| `trample` `goesUnder`                                         | `Mirror`              | Nobody                                                      |
| `moors`                                                       | `Mirror` `OpenTown`   | Nobody                                                      |
| Of what stays: `offRound`                                     | `Mirror`              | `sails`                                                     |
| Of what stays: `unpark` `remove` `driverOf` `isHeld` `flash` … | `Mirror` or `OpenTown` | Look at each: this list was not finished                    |

**Read what a replacement does.** `Mirror` may call `super`, and then the code of the town runs there after all.

## What the planter says

`node scripts/refactor/plant.mjs play/town.ts <names> --scenes none --fast --tests <files>`. Each group ran once, on a machine that is not
to be trusted, and what was missed was not asked again alone. **So it says where to look, and is no proof.**

| Group                                                | Files asked                  | Seen      |
| ---------------------------------------------------- | ---------------------------- | --------- |
| `isSturdy` `trample` `isAfloat` `slips` `comesOff`   | `play/rafts`                 | 5 of 22   |
| `splinter`                                           | `play/rafts`                 | 4 of 29   |
| `hangsLoose` `castsOff`                              | `play/rafts`                 | 12 of 49  |
| `goesAdrift` `liesOn`                                | `play/rafts`                 | 0 of 38   |
| `ploughs` `PLOUGHS`                                  | `play/rafts`                 | 0 of 120  |
| `goesUnder` `moors`                                  | `play/overboard`, `afloat`   | 6 of 21   |
| `berth` `mooringNear` `boatsNear` `marinas` `berthAt` | `play/visits`, `afloat`      | 15 of 34  |
| `waterDoors` `docks`                                 | `play/waterdoor`, `docks`    | 11 of 56  |
| `drifts`                                             |                              | Not asked |
| `sails` `TOWERS` `SOFT` `OVER`                       |                              | Not asked |

**The five groups of the piers are not "nobody sees it".** No boat sails into a pier in `play/rafts.test.ts`. That is in
`traffic/planks.test.ts`, "a boat and a pier", and with two players in `room/boats.test.ts`. Ask those two first. In one go with four files
the first group did not end in 25 minutes, twice. With one or two files each group took 1 to 3 minutes.

### Piers, missed by `play/rafts.test.ts` alone

`isSturdy`

- 1709: `d.what === "dock"` is true; `d.foot` is true; the docks are left out
- 1711: gives nothing back; 1.4 is more

`trample`

- 1886: a cart that is broken pays again; no cart pays; `rubble` is gone
- 1887: `smashCart` is gone
- 1889: `show` is gone; `h` is 1
- 1891: the shout is gone

`isAfloat`, `slips`, `comesOff`

- 1791: a ship does not count
- 1796: `own === car` is true, and false; `moored.delete` is gone
- 1801: `rafts.loses` is gone

`splinter`

- 1717: a piece that floats is not known as one
- 1719: `!raft` is true, and false
- 1722 to 1725, a piece that floats: `rubble`, `show` with its `h`, `flash` and `comesOff` are gone
- 1728: `rubble` is gone
- 1730: `show` is gone; `h` is 1
- 1731: the splash is gone
- 1733: nothing that stands on it falls; a car does too; what is gone already does too; what does not stand on it does too
- 1734: `take` is gone
- 1738: nobody falls in; everybody does; how high they are; whether they stand on it
- 1739: `leave` is gone
- 1740: `flash` is gone; which dice

`hangsLoose`

- 1748: what is sturdy floats away too

`castsOff`

- 1758: nothing falls over; a car does too; what is gone already does too; what does not stand on it does too
- 1759: `take` is gone
- 1760: `pole` is true, and false; `show` is gone; `vx` and `vy`
- 1765: nobody jumps; everybody does; how high they are; who lies there; whether they stand on it
- 1767: `leave` is gone
- 1768: `flash` is gone; which dice
- 1772: 60 is more
- 1774: all boats; one that is gone already; one that is far away
- 1775: a boat that does not hang on it comes loose too
- 1778: every boat slips; one that is not tied to a pier; one that is far away; one that does not hang on it
- 1781: which raft is the smallest
- 1782: `!least` is true, and false
- 1784: `show` is gone; `h`, `vx` and `vy`
- 1785: `drop` is gone

`goesAdrift`: every mistake there is, 1807 to 1832

- 1807: it stops always, and never; with one raft
- 1808: `rafted` is not emptied, or keeps one
- 1810: `push` is gone
- 1814: what is no boat counts as steered; and a boat without a driver
- 1817: 20 is more; `far - 20`
- 1819: each of the four sides
- 1820: `r.boat` is true, and false; `push` is gone
- 1823: `rafts.step` is gone
- 1824, 1825: `carry` is gone
- 1828: once a second is never, always, or every 1.3 seconds
- 1830: no boat; all of them; one that is gone already; 40 is more; how far away
- 1832: `leansOn` is true, and false; `unpark` is gone

`liesOn`: every mistake there is

- 1838: 0.6 is more; how high it is; whether it lies on it
- 1839: a boat; a car with a driver; a car somewhere else
- 1840: gives nothing back

`ploughs`: every mistake there is, all 120, 1850 to 1879 and `PLOUGHS` in 211. One test gets as far as 1851, and none further

### Boats

`goesUnder`, missed by `overboard` and `afloat`

- 2402: the splash is gone
- 2404: the water puts it out always, and never; `!burnt` is true; `isUnder` is true
- 2406: `doused` is gone, or false
- 2407: every fire goes out; none does; `left = 0` is gone, or 1

`moors`, missed by the same

- 2532: `null` moors too
- 2533: whose boat it is is true, and false; `delete` is gone

`berth`, missed by `visits` and `afloat`

- 2415: works it out every time. That is only slower: nobody can see it, but the cache would be of no use
- 2418: a boat that nobody can step into dry has a place
- 2419: does not keep it. The same as 2415

`mooringNear`: every mistake there is. Neither of these two files gets there

- 2469: where it measures from, twice
- 2470: gives nothing back
- 2471: only what is gone already
- 2472: the order
- 2473: no water under it; no place to step in

`boatsNear`

- 2478: where it measures from, twice
- 2481: the order
- 2483: a boat without a place to step in

`berthAt`

- 2497: where it measures from, twice
- 2498: the order
- 2500: a boat without a place to step in
- 2502: `undefined` and not `null`

`waterDoors`, missed by `waterdoor` and `docks`

- 2426: works it out every time. As 2415
- 2429 to 2431, `inHouse`: every mistake there is. Neither of these two files gets there
- 2434: a house is not in the way
- 2437: a car is in the way; where it measures from, twice; 0.5 and 0.3 are more; `- 0.3`
- 2435: nothing that stands there is in the way
- 2439: each of the four sides; 60 is more, 4 times
- 2440: on the road and beside it change places
- 2438: a road is not in the way

`docks`, missed by the same

- 2454: 6 is more
- 2456, the boat it measures with: 7 and 2.4 are more; `vx`, `vy` and `spin` are 1; `mass` is more

## What to look for by hand

The planter does not make these, and in H2 the reviewer found seven of them:

- Lines in another order. In `castsOff`: `rafts.launch` before the pieces are taken. In `sails`: `ploughs` before `sail`, and `crash` after the rafts.
- A list and its copy: `[...flow.people.walkers]` in `splinter` and `castsOff`, because `leave` takes one off.
- The first or the last: which raft goes when there are more than `MOST_RAFTS`.
- `continue` or `return` in a loop.
- What a second call does: `sturdy`, `berths`, `byWater` and `havens` are kept after the first time.
