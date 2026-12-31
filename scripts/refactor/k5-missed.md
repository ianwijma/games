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
- **Not done yet:** the other 167 against the tests. `room/reports.test.ts` and `room/pagesays.test.ts` surely see many of those that drop a
  report, so "no scene" is not yet "nobody".

## Swaps, doubles, late answers, and the rule of the town on a page

`plant-page.mjs` plants 330 of those: `--list` prints them. Only those about the step, `left`, `leave` and `launch` were played.

- **Seen by `pagestep.test.ts`:** 11, 63, 211, 305 to 316, 320 to 326, 328, 329. **By a scene:** 11, 62, 63, 73, 75, 100, 101, 211, 305, 320 to 324.
- **In all 45 scenes the same:** 311 (rafts and oil change places). The other swaps of the step were stopped before their end.
- **Nobody can see them, the second time does nothing:** 317, 318, 319, 327.
- **Not done yet:** all others.
