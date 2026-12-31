# Part K5: the report

Scratch, never in a pull request. 31 December 2026, for the heads `4b8b4df8` (#366) and `e9776a0f` (#368).

## What moved

| Pull request | What |
| --- | --- |
| #363 | The pins of a page's step: `room/pagestep.test.ts` |
| #366 | The contract: `room/pagesystems.ts` with `FOLLOWS` and `PAGE_CLASSES`. `Mirror.step` walks the list. No feature moves |
| #368 | The first that uses it: rockets, bottles and grenades are `town.systems.shells`, and a page has `ShellsOnPage` in `room/mirror/shells.ts` |

No change in behaviour was accepted, not even a small one. No bugs were found. No question is open.

## A feature with a side for a page, step by step

After the seven steps of K1.

1. **Plant first.** What nobody sees of its methods is below. It gets a test or a scene before the move, in a commit that is green on the old code too.
2. **Its class** goes in `features/<name>/page.ts`, or in `room/mirror/<name>.ts` as long as it has no folder. It extends the class with the
   rules and says `declare protected readonly town: PageHost`. So `private town` in the class with the rules becomes `protected`. No constructor.
3. **Two lines in `room/pagesystems.ts`:** its type in `PageSystems`, its class in `PAGE_CLASSES`. Without a side for a page it is one line: the
   class with the rules.
4. **A step on a page** is `follows()`. Change its own line in `FOLLOWS`, at the same place. No such step: no line.
5. **A word in `ON_A_PAGE`** of `pagesystems.test.ts` for every public method: `page` or `same`. What only a page has, such as `hears`, is `page`. A
   getter, or something protected, only needs one when the page replaces it.
6. **Take its methods out of `Mirror`.** On `Town` a thin one stays that calls the system.
7. **For each of those: who uses it from inside the system?** That went past `Mirror`, and now it sends. Then what others call gets a name of its own, as
   `shoots` beside `launch`. A test finds it in the class. **By hand:** another system, and a function beside the class.
8. **What came first stays first.** Some send before they do it here, some after, some only when it worked, some send what was true before. No
   test sees that in general. Write one, as `pagestep.test.ts` does for `launch`.
9. **State that only a page has** is a field of its class, with its line in `MOVED.town`.
10. **`structure.json`:** the file with the class goes in the group of `room/part.ts` under `typeCircles`. It knows its page, and a page knows its systems.

## X0, the races

The first with state that only a page has, and with an answer from what it knows. The shells prove neither.

| Today in `Mirror` | Then |
| --- | --- |
| `asksRace`: sends, and says true. It does not call the town's | `asks` in the class of the page, without `super` |
| `raceOf`: from `race` and `raced`, with the time that passed | `sight` in the class of the page |
| `[this.race, this.raced] = [near.race, this.now]` in `hear` | `hears(near.race)`, at the same place, called by its `WirePart` |

- **Words:** `asks`, `sight` and `hears` are `page`. `inRing`, `stop`, `holds`, `has` and `wishOf` are `same`. `course` is a getter that a page does not
  replace, so it needs none.
- **From inside:** `Races` calls none of its own public methods with `this.`. The names `race` and `raced` are free in it.
- **No step on a page,** so no line in `FOLLOWS`.
- **`MOVED.town`:** `"systems.races": "races"`, `"systems.races.race": "race"` and `"systems.races.raced": "raced"`. By the code of `snap.ts` all of them are
  found first, and then they move, so one inside another works. Nobody did it yet.
- **Nobody sees:** `raceOf` 309 (the time before the start does not count down), and the answer of `asksRace` (1, 2).

## N3, N4 and N6

- **N3, the pieces of `Mirror`:** by my count about 46 of the 102 methods belong to a feature, and 56 to the town itself.
- Of `FOLLOWS` six lines call `Mirror`: `leftWheel`, `leftSeat`, `letsDown`, `rollsOn`, `floatOn`, `fades`. They stand in `Itself`. Who moves one takes it
  out of there.
- `forget` and `dawn` clear state for each feature by its name. A list for that only when a second feature needs it.
- **`bags` and `flying` are getters** that `Mirror` replaces, and `play/supplies.ts` reads its own `this.bags`. When those move, step 7 is about them.
- **N4 and N6:** `WirePart.hear` hands the news to `page.systems.<name>`. What has a place of its own in `Mirror.hear` stays a named call: rafts, oil, pools
  on a deck.

## What nobody sees of a page, by method

474 single mistakes in the methods that `Mirror` replaces, on commit `08d6fee1`. The 45 scenes of then saw 297. The other 177:

| | |
| --- | --- |
| Seen by `pagestep`, `reports` or `pagesays.test.ts` | 26 |
| The code does the same, so nobody can see it | 4 |
| **Seen by none of these** | **147** |

"Nobody" is those 45 scenes, of which at most 6 were tried for each mistake, and those three files. The other tests of `room/` and the nine newer scenes were
not asked. What each one is: `k5-missed.md`.

| Who moves it | How many | Which |
| --- | --- | --- |
| Cars and seats (N3) | 71 | `hasSeat` 12, `meet` 8, `holdsOthers` 7, `board` 5, `hasPassenger` 5, `reels` 4, `shove` 4, `uncouple` 4, `isHeld` 3, `offField` 3, `outOfYard` 3, `batter` 2, `rideAlong` 2, `tellsWhere` 2, and 1 each: `boards` `cameFrom` `dent` `driverOf` `letOut` `outOfTraffic` `remove` |
| Bags, buyers, garage, money | 18 | `loadsUp` 5, `grab` 3, `sell` 2, `unloads` 2, and 1 each: `earn` `lose` `mend` `pay` `respray` `spends` |
| People on the street | 18 | `punch` 10, `knockDown` 7, `runDown` 1 |
| Casino | 8 | `cough` 4, `sitDown` 2, `bets` 1, `standUp` 1 |
| Fire, hoses | 8 | `kindles` 3, `torch` 3, `hosesFor` 1, `light` 1 |
| Shops and their people | 7 | `brawl` 5, `leaves` 2 |
| Police | 6 | `crewed`, `flying`, `forces`, `hasSiren`, `hitAir`, `shootsInto` |
| Rafts, wrecks in the water | 4 | `splinter` 2, `comesOff` 1, `unboxes` 1 |
| Races (X0) | 3 | `asksRace` 2, `raceOf` 1 |
| Jobs, hold-ups | 2 | `jobDoes`, `letsTillGo` |
| What stands in the street, jumps | 2 | `trample`, `jumped` |

- **The pattern:** when a report goes missing, a test sees it nearly always. What a page does at once by itself, and what it answers from what it knows, hardly
  anybody sees. So look there first.
- **Two reports that can go missing unseen:** the `pull` of `offField` and of `outOfYard`.
- **Swaps, doubles, late answers, and the rule of the town on a page:** 330 are written in `plant-page.mjs`, and only those about the step, `left`, `leave` and
  `launch` were played.

## Numbers

| | #366 | #368 |
| --- | --- | --- |
| The lock, on CI | 54 of 54 the same as develop | 54 of 54 the same as #366 |
| The long evening | 9 of 9, for `c9b88e62` against `0b329057` | 9 of 9, for `4ee682c1` against `0139597e` |
| Mistakes planted | 68 of 68 seen | 14 of 14 seen |
| New files in a circle with types | 1 | 1 |

## Not proven

- **The speed.** The lead measures it on the PC. On the devbox the difference was inside the noise.
- **State that only a page has, and an answer from what is known.** X0 proves those two first.
- **The order of "here, and sends":** no test in general.

**Known and left:** a field `systems` with a value in `Mirror` makes a second set. That does no harm as long as a class only keeps its page. A field without a value wipes
them, and that a test sees.
