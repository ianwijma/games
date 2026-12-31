# Part K5: what no scene sees of a page

Scratch, never in a pull request. For parts X0, N3 and N6: whoever moves such a method adds the scene or the test then.

## The numbers

They are mistakes in `room/mirror.ts` of commit `08d6fee1`: in all overrides of `Mirror`, and in `left` and `leave`. 474 in all, 297 seen by
a scene, 177 not. This prints the line and the mistake of each number, in `games/crime-or-die`:

```sh
NAMES="$(awk 'NR>395' src/room/mirror.ts | grep -oE '^  override (get )?[a-zA-Z]+' | sed -E 's/  override (get )?//' | sort -u | paste -sd,),left,leave"
node ../../scripts/refactor/plant.mjs room/mirror.ts "$NAMES" --list
node ../../scripts/refactor/plant.mjs room/mirror.ts "$NAMES" --these 5,22 --tests src/room/reports.test.ts
```

**In no scene it matters (101):** 5,22,38,39,41,50,51,53,66,70,78,90,91,92,93,94,104,114,116,121,122,123,124,125,126,127,129,132,146,147,148,149,150,151,152,153,154,155,156,157,158,159,160,166,176,177,178,179,180,181,182,183,184,185,196,225,232,233,256,257,263,264,265,266,275,280,281,282,286,287,288,289,315,316,317,318,321,325,326,336,343,345,350,357,358,359,360,361,364,367,368,370,372,435,439,440,441,446,454,463,467

**A scene gets there and is the same (76), but at most 6 scenes were tried for each:** 1,2,7,9,14,20,29,32,36,40,42,48,54,55,56,62,74,80,81,85,86,87,96,98,99,102,103,107,108,109,110,111,112,120,130,133,138,143,161,167,170,172,187,204,243,250,253,284,292,295,296,298,300,301,309,327,330,348,362,376,378,381,392,412,418,422,431,432,436,437,447,452,453,457,470,473

- **Already seen by `room/pagestep.test.ts` (pull request 363):** 161, 378, 381, 412, 470, 473.
- **Nobody can see them, the code does the same:** 392, 418, 422, 467.
- **The other 167 were tried against `room/reports.test.ts`, `room/pagesays.test.ts` and `room/pagestep.test.ts`** on 31 December. Those see
  20: 50,70,116,146,148,151,153,156,177,178,179,183,257,263,326,343,358,367,440,463. Nearly all of them drop a report.
- **So 147 are seen by none of the 45 scenes of that commit and none of those three files.** The other tests of `room/` were not asked: all of
  them take over a quarter of an hour for one mistake. And there are 54 scenes now, which were not asked either.
- **Two of the 147 drop a report:** 264 (`offField`) and 280 (`outOfYard`), both `pull`.

| Method | Of the 147 | Their numbers |
| --- | --- | --- |
| `hasSeat` | 12 | 96,98,99,102,103,104,107,108,109,110,111,112 |
| `punch` | 10 | 286,287,288,289,292,295,296,298,300,301 |
| `meet` | 8 | 196,204,225,232,233,243,250,253 |
| `holdsOthers` | 7 | 121,122,123,124,125,126,127 |
| `knockDown` | 7 | 152,154,155,157,158,159,160 |
| `board` | 5 | 14,20,22,29,32 |
| `brawl` | 5 | 38,39,40,41,42 |
| `hasPassenger` | 5 | 90,91,92,93,94 |
| `loadsUp` | 5 | 180,181,182,184,185 |
| `cough` | 4 | 53,54,55,56 |
| `reels` | 4 | 315,316,317,318 |
| `shove` | 4 | 357,359,360,361 |
| `uncouple` | 4 | 446,447,452,453 |
| `grab` | 3 | 85,86,87 |
| `isHeld` | 3 | 130,132,133 |
| `kindles` | 3 | 147,149,150 |
| `offField` | 3 | 264,265,266 |
| `outOfYard` | 3 | 280,281,282 |
| `torch` | 3 | 435,436,437 |
| 2 each | 18 | `asksRace` 1,2; `batter` 5,7; `leaves` 166,167; `rideAlong` 327,330; `sell` 345,348; `sitDown` 362,364; `splinter` 370,372; `tellsWhere` 431,432; `unloads` 454,457 |
| 1 each | 31 | `bets` 9; `boards` 36; `cameFrom` 48; `comesOff` 51; `crewed` 62; `dent` 66; `driverOf` 74; `earn` 78; `flying` 80; `forces` 81; `hasSiren` 114; `hitAir` 120; `hosesFor` 129; `jobDoes` 138; `jumped` 143; `letOut` 170; `letsTillGo` 172; `light` 176; `lose` 187; `mend` 256; `outOfTraffic` 275; `pay` 284; `raceOf` 309; `remove` 321; `respray` 325; `runDown` 336; `shootsInto` 350; `spends` 368; `standUp` 376; `trample` 439; `unboxes` 441 |

## Swaps, doubles, late answers, and the rule of the town on a page

`plant-page.mjs` plants 330 of those: `--list` prints them. Only those about the step, `left`, `leave` and `launch` were played.

- **Seen by `pagestep.test.ts`:** 11, 63, 211, 305 to 316, 320 to 326, 328, 329. **By a scene:** 11, 62, 63, 73, 75, 100, 101, 211, 305, 320 to 324.
- **In all 45 scenes the same:** 311 (rafts and oil change places). The other swaps of the step were stopped before their end.
- **Nobody can see them, the second time does nothing:** 317, 318, 319, 327.
- **Not done yet:** all others.
