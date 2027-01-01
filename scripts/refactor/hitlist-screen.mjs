// Part X34 of the refactor of Crime or Die, before the folder: the screen of everybody's own hit list in files that fit it. How to run it,
// and what to look at after: README.md in this folder.
//
// The app and the line at the top were one file, and in a feature folder they are two layers. What a place is called both of them say, so that
// is a file of its own. The picture of a car goes down to `designer/`: the app with the cars that somebody wants shows it too, and a feature
// takes no values from `room/`.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

export const PLAN = planOf({
  name: "X34, the screen of the hit list",
  moves: [
    {
      from: "src/room/hitlist",
      to: "src/room/hitwhere",
      about:
        "What a place on their own hit list is called, for the app and for the line at the top.",
      names: ["placeOf"],
    },
    {
      from: "src/room/hitlist",
      to: "src/room/hitline",
      about:
        "One line at the top of the screen, as long as they are in the middle of a job on their own list (row 50).",
      names: ["HURRY", "HitLine"],
    },
    {
      from: "src/room/wanted",
      to: "src/designer/carpicture",
      about: "The picture of a car from above, on a card of an app.",
      names: ["WIDE", "HIGH", "Picture"],
    },
  ],
  exports: [
    {
      ...{ file: "src/room/hitwhere", name: "placeOf" },
      why: "The app and the line at the top both say where something is.",
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
