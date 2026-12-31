// Part U9, lane d, of the refactor of Crime or Die: the types that hold files of `draw/` in a circle go to small files. How to run
// it, and what to look at after: README.md in this folder.
//
// `Floor` is a class, so a value too, but it is all that `stopworks.ts` needs of `transit.ts`. The circle around the class `Life` is
// not here: that one cannot move, because its own file calls all who need it.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

export const PLAN = planOf({
  name: "U9d, types of draw",
  moves: [
    {
      from: "src/draw/boats",
      to: "src/draw/boatshape",
      about: "How a boat lies in the water, and what draws one kind of boat.",
      names: ["Afloat", "Shape"],
    },
    {
      from: "src/draw/transit",
      to: "src/draw/floor",
      about: "One floor of all that trams, trains and buses have in the street.",
      names: ["Floor"],
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
