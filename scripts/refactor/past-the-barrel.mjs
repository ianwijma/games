// Part U8 of the refactor of Crime or Die: every file takes what it needs of `map/` from the file where that is made, and no longer
// through `map/index.ts`. Who wants a file of 124 lines got 30,000. How to run it, and what to look at after: README.md in this
// folder.
//
// It follows the barrel, never the name: `diceOf` of a city is made in `map/code.ts`, and `map/spotdice.ts` has another one. What
// the barrel gives another name, such as `TripKind`, keeps it: `type Kind as TripKind`. A file of `map/` that hands on what
// another one made is passed as well. The barrel itself stays: the package and the command line use it.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

export const PLAN = planOf({
  name: "U8, past the barrel",
  barrel: { file: "src/map/index", keeps: "cli/" },
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
