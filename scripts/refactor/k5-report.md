# Part K5: report, a draft

Scratch, never in a pull request. The numbers with a question mark are filled in when they are known.

## What X0, N3, N4, N6 and the H parts must know

**A feature with a side for a page, step by step** (after the seven steps of K1)

1. Write its class in `features/<name>/page.ts` (until then `room/mirror/<name>.ts`). It extends the class with the rules, and says
   `declare protected readonly town: PageHost`. So `town` is `protected` in the class with the rules, and not `private`. No constructor.
2. Two lines in `room/pagesystems.ts`: the type in `PageSystems`, the class in `PAGE_CLASSES`. Without a side for a page: one line, the class
   with the rules.
3. It has a step on a page: `follows()`, and change its own line in `FOLLOWS`, at the same place.
4. For every public method one word in `ON_A_PAGE` of `pagesystems.test.ts`: `page` or `same`.
5. Take its methods out of `Mirror`. On `Town` a thin one stays that calls the system.
6. **For each of those: who calls it from inside the system?** Such a call went past `Mirror`, and now it sends. When there is one, give what
   others call a name of its own, as `shoots` beside `launch`. The test finds `this.x`. It does not find `const { x } = this`, nor another
   system that calls it.
7. **What came first stays first.** Some send before they do it here, some after, some only when it worked, some send what was true before.
   No test looks at that.
8. State that only a page has is a field of its class. For the lock: `"systems.<name>.<field>": "<field>"` in `MOVED.town`, beside
   `"systems.<name>": "<name>"`. Nobody did that yet.

**X0, the races.** The first with state that only a page has (`race`, `raced`) and with an answer (`raceOf`). The shells prove neither. They
have no step on a page, so no line in `FOLLOWS`.

**N3, the pieces of `Mirror`.** By my count about 46 of the 102 methods belong to a feature, and 56 to the town itself. Of `FOLLOWS` six lines
call `Mirror`: `leftWheel`, `leftSeat`, `letsDown`, `rollsOn`, `floatOn`, `fades`. They stand in `Itself`. Who moves one takes it out of there.
`forget` and `dawn` clear state for each feature by its name. A list for that only when a second feature needs it.

**N4 and N6.** `WirePart.hear` hands the news to `page.systems.<name>`. What has a place of its own in `Mirror.hear` stays a named call: rafts,
oil, pools on a deck.

## What no scene sees of a page, by method

474 single mistakes in the methods that `Mirror` replaces: the scenes see 297. Of the other 177 the scenes never reach 101. **Only those about
the step, `left`, `leave` and `launch` were tried against the tests**, so this is "no scene", and not "nobody". The numbers: `k5-missed.md`.

| Who moves it | No scene gets to the line that matters | A scene gets there and is the same (6 scenes tried at most) |
| --- | --- | --- |
| Races (X0) | | `raceOf` 1, `asksRace` 2 |
| Casino | `sitDown` 1, `cough` 1 | `sitDown` 1, `cough` 3, `standUp` 1, `bets` 1 |
| Jobs, hold-ups | | `jobDoes` 1, `letsTillGo` 1 |
| Fire, hoses | `kindles` 6, `light` 3, `torch` 1, `scald` 1, `hosesFor` 1 | `torch` 2 |
| Police | `caught` 1, `yields` 1, `hitAir` 1, `hasSiren` 1, `shootsInto` 1 | `flying` 1, `forces` 1, `crewed` 1, `hitAir` 1 |
| Bags, buyers, garage, money | `loadsUp` 7, `mend` 2, `respray` 2, `spends` 2, `sell` 1, `unloads` 1, `earn` 1 | `grab` 3, `sell` 1, `unloads` 1, `pay` 1, `lose` 1 |
| Shops and their people | `brawl` 3, `leaves` 1 | `brawl` 2, `leaves` 1 |
| Rafts, wrecks in the water | `splinter` 2, `comesOff` 1, `unboxes` 1 | |
| People on the street | `knockDown` 9, `punch` 4, `runDown` 1 | `punch` 6 |
| Cars and seats (N3) | `holdsOthers` 7, `hasPassenger` 5, `shove` 5, `meet` 4, `reels` 4, `offField` 3, `outOfYard` 3, and 1 each: `hasSeat` `isHeld` `board` `dent` `uncouple` `batter` `outOfTraffic` `numbered` `remove` | `hasSeat` 11, `board` 4, `meet` 4, `uncouple` 3, `isHeld` 2, `tellsWhere` 2, `rideAlong` 2, and 1 each: `driverOf` `cameFrom` `boards` `letOut` `batter` |
| What stands in the street, clothes, jumps | `trample` 2, `dress` 1 | `jumped` 1 |

- **Swaps, doubles, late answers and the rule of the town on a page:** 330 are written, only those about the step were played.
- **The ones to look at first:** `knockDown`, `holdsOthers`, `loadsUp`, `kindles`. No scene gets there at all.

## Numbers

- Guest's step before, with the list, with the shells: ?, ?, ?
- The long evening of both: ?
- Circles with types: 89, then 90 with the contract, 91 with the shells.

## Unproven

- State that only a page has, and an answer from what is known. X0 proves those two first.
- The order of "here, and sends": a rule in a comment, no test.
- The lines of `FOLLOWS` cost what the lists of K1 cost the host: not measured yet.
