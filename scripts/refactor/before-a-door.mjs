// Part H11 of the refactor of Crime or Die: where somebody stands before the door of a shop goes to a small file. The class `Indoors` and
// the functions that leave it (`play/indoors/buildings.ts`) both need that value, and in `play/indoors.ts` it would be a circle. How to
// run it, and what to look at after: README.md in this folder.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

export const PLAN = planOf({
  name: "H11, before a door",
  moves: [
    {
      from: "src/play/indoors",
      to: "src/play/indoors/doors",
      about: "Before the door of a shop: where somebody stands there, and how far away it is.",
      names: ["Before", "beforeDoor", "doorTo"],
    },
  ],
  exports: [
    {
      file: "src/play/indoors/doors",
      name: "doorTo",
      why: "`Indoors` furnishes the closest shop with it, and the lists of buildings sort by it.",
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
