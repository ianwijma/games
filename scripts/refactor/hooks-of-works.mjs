// Part Q3 of the refactor of Crime or Die: out of `traffic/works.ts` goes what the hooks of the cranes and the arm of a digger do by the
// clock, with its numbers. How to run it, and what to look at after: README.md in this folder.
//
// `Machine` and `Hook` go along to a small file: taken from `works.ts`, the new file would be in a circle of types with it. The other types
// go in the same way later, with those of the people and the cars. The class stays whole: what is where, and who works there.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOOKS = "src/traffic/hooks";
/** Private until now, and `works.ts` still uses them. */
const SHARED = ["turnBy", "modulo", "gantryHook", "striderHook", "craneHook"];

export const PLAN = planOf({
  name: "Q3, the hooks of traffic/works.ts",
  moves: [
    {
      from: "src/traffic/works",
      to: "src/traffic/atwork",
      about:
        "What is at work in the harbour, on building sites and in the quarry. `works.ts` says where it is.",
      names: ["MachineName", "Machine", "Hook"],
    },
    {
      from: "src/traffic/works",
      to: HOOKS,
      about:
        "Where the hook of a crane hangs and how a digger swings, by the clock and their dice. `works.ts` knows which ones there are.",
      names: [
        ...["CYCLE", "CRANE_ROUND", "DIG_ROUND", "SWEEP", "turnBy", "boxDice", "ease", "modulo"],
        ...["ON_SHIP", "ON_WHEELS", "ON_WAY", "SEA", "gantryHook", "STRIDER", "ROW", "TOP"],
        ...["striderHook", "craneHook", "digging"],
      ],
    },
  ],
  exports: SHARED.map((name) => ({
    file: HOOKS,
    name,
    why: "`works.ts` still uses it, and it was private there.",
  })),
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
