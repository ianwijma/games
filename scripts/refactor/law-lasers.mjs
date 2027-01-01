// Part X15 of the refactor of Crime or Die: the red lines of the army go out of `draw/law.ts` into a file of their own. `life.ts` takes other
// things from there, so with a drawer in it those two would be in a circle. How to run it, and what the proof looks at: README.md here.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

export const PLAN = planOf({
  name: "X15, the red lines out of the drawing of the police",
  moves: [
    {
      from: "src/draw/law",
      to: "src/draw/lasers",
      about:
        "The red lines of the army: of a sharpshooter who aims, and of a tank that holds still. They say that a shot comes, and where from.",
      names: ["drawLasers"],
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
