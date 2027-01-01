// Part Q6 of the refactor of Crime or Die: the map maker goes to a folder of its own, `maker/`, and `designer/` is only the screen of the
// game. Whole files, in one run. How to run it, and what to look at after: README.md in this folder.
//
// Three things are of both, so they go to where both may take them:
//
// - `legs`: the steps of a trip, that the phone shows too. What the planner is stays with the map maker
// - `weight`: how big a map gets. It is only about settings, so it goes to `level/`
// - `worker`: it makes the city, also for who plays. It takes `keepCity` from `room/`, so it goes there
//
// By hand before it: the type `FromLobby` to `room/lobbymaker.ts`. A file that somebody loads with `import()` cannot give something away
// here. By hand, in the commits after it: `structure.json`, `package.json`, `cli/`, the paths in comments and the documents.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const here = (...names) => names.map((name) => [`src/designer/${name}`, `src/maker/${name}`]);

export const PLAN = planOf({
  name: "Q6, the map maker",
  files: [
    ...here("Designer", "buildings", "controls", "lift", "popups", "speed", "spot", "board"),
    ...here("icons", "scores", "surprise", "shelf", "trip"),
    ["src/designer/weight", "src/level/weight"],
    ["src/designer/worker", "src/room/cityworker"],
    // The tests, and their helper.
    ...here("testmaker", "making.test", "makerpage.test", "shelf.test", "spot.test"),
    ["src/designer/weight.test", "src/level/weight.test"],
  ],
  moves: [
    {
      from: "src/designer/trip",
      to: "src/designer/legs",
      about:
        "The steps of a trip, one below the other: where to walk, get on, change and get off. On the phone, and in the trip planner of the map maker.",
      names: [
        ...["clock", "metres", "css", "WORDS", "STATIONS", "TIGHT", "THERE"],
        ...["Gap", "OnFoot", "OnBoard", "Legs"],
      ],
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
