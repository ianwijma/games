// Part X07 of the refactor of Crime or Die, before the container ships go to their folder: what the job "Ship Happens" asks about the deck of
// one comes out of the file of its crew. The jobs are a feature of their own, and a feature takes nothing from another one. How to run it:
// README.md in this folder.
//
// Who is on board, and whether two can see each other there. The crew finds its way round the containers with the same question, so that one
// is exported now.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

export const PLAN = planOf({
  name: "X07, the deck of a ship apart from its crew",
  moves: [
    {
      from: "src/play/crew",
      to: "src/play/shipdeck",
      about:
        "Who is on the deck of a container ship, and whether two can see each other there. Its crew asks that, and so does the job on one. No screen.",
      names: ["Spot", "OnDeck", "isAboard", "isOpen", "isClear"],
    },
  ],
  exports: ["Spot", "OnDeck", "isOpen"].map((name) => ({
    ...{ file: "src/play/shipdeck", name },
    why: "The crew finds its way between the containers with it.",
  })),
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
