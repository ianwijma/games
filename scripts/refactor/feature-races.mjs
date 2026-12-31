// Part X0 of the refactor of Crime or Die: the rules of the boat races go to their folder, with their tests. How to run it, and what to
// look at after: README.md in this folder. It is also the example for the features that follow.
//
// Whole files go with `files`, and what others may know of them goes to `types` with `moves`. Every import in the game is written new by
// it, also in tests and scenes. By hand, in the commits after it: the pins (`.json`), the style sheet, and the lines in the lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/races";

export const PLAN = planOf({
  name: "X0, the rules of the boat races",
  files: [
    ["src/play/races", `${HOME}/rules`],
    ["src/play/course", `${HOME}/rules-course`],
    ["src/play/racephases.test", `${HOME}/rules.test`],
    ["src/play/races.test", `${HOME}/sailing.test`],
    ["src/play/testrace", `${HOME}/testrace`],
  ],
  moves: [
    {
      from: "src/play/races",
      to: `${HOME}/types`,
      about:
        "What others may know of a boat race: what a page has to show of it, and where the lap runs.",
      names: [
        ...["RACES", "RaceKind", "RACE_ASKS", "RaceAsk", "RacePhase", "MEDALS", "Medal"],
        "RaceSight",
      ],
    },
    { from: "src/play/course", to: `${HOME}/types`, names: ["Spot", "Mark", "Course"] },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
