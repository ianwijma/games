// Part X09 of the refactor of Crime or Die, its last run: the ways of the cars that take the ferry, over a landing and onto the deck, go to
// the folder of those cars. In the game nobody else takes something from that file. How to run it: README.md in this folder. The run
// before it: `feature-ferrycars.mjs`.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

export const PLAN = planOf({
  name: "X09, the ways of the cars that take the ferry",
  files: [["src/traffic/ferrylanes", "src/features/ferrycars/rules-lanes"]],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
