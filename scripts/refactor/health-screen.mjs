// Part X24 of the refactor of Crime or Die: the screen of who is down is cut out of that of how everybody is doing, before it goes to its
// folder. How to run it, and what to look at after: README.md in this folder.
//
// `designer/vitals.tsx` had two things in it. What the whole screen asks stays: how they are doing, the bar and the red edge. What only who is
// down, in a bed or on the way to the hospital sees goes to `healthparts.tsx`, where those are made into parts of the screen already.
// By hand, in a commit after it: the comments at the top of both files.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

export const PLAN = planOf({
  name: "X24, the screen of who is down in a file of its own",
  moves: [
    {
      from: "src/designer/vitals",
      to: "src/designer/healthparts",
      names: ["CLOSES", "Eyes", "lostText", "InBed", "Down"],
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
