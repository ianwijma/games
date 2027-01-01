// Part X19 of the refactor of Crime or Die, the first step of the cut of `play/fight.ts`: the numbers that its class and more than one piece of it
// ask, or who draws a shot. They go first, or the class and a piece would take values from each other. How to run it, and what to look at after:
// README.md in this folder. The pieces themselves are in `part-plans-fight.mjs`.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const NUMBERS = "src/play/fight/numbers";

export const PLAN = planOf({
  name: "X19, the numbers of a fight",
  moves: [
    {
      from: "src/play/fight",
      to: NUMBERS,
      about:
        "The numbers of a fight that more than one piece of it asks, or who draws a shot. The others stand with the piece that asks them.",
      names: ["MUZZLE", "LINGERS", "CLOSE_BY", "FLASH", "MOST_TRACES"],
    },
  ],
  exports: [
    {
      file: NUMBERS,
      name: "LINGERS",
      why: "a step is in `fight.ts`, and the cannon of a tank in `fight/trigger.ts`",
    },
    {
      file: NUMBERS,
      name: "CLOSE_BY",
      why: "where they aim is in `fight.ts`, and how far they throw in `fight/trigger.ts`",
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
