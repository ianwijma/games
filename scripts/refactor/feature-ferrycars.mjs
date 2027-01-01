// Part X09 of the refactor of Crime or Die: the cars of the game that take the ferry go to their folder. How to run it, and what to look at
// after: README.md in this folder. `feature-races.mjs` is the example for a feature with all layers. This one has three of them: the rules,
// the landings in the lists of the phone, and their marks on the maps.
//
// All three go through their lists by then, so nothing in here is more than a move. The ferry itself stays where it is: its timetable and
// the ways of these cars in `traffic/`, its deck in `play/ships.ts`, and what its signs say in `play/ferrysign.ts`, which public transport
// asks. So do the tests about those: `ferry`, `ferrytaken`, `ferrytrip` and `room/ferry`. By hand, in the commits after it: the paths in
// comments, `structure.json`, `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/ferrycars";

export const PLAN = planOf({
  name: "X09, the cars that take the ferry",
  files: [
    ["src/play/ferrycars", `${HOME}/rules`],
    ["src/play/places/ferrycars", `${HOME}/places`],
    ["src/draw/mapmarks/ferrycars", `${HOME}/marks`],
    // The tests: each rule by itself on a sea of paper, with its helper, and then a real city.
    ["src/play/ferrywait.test", `${HOME}/rules.test`],
    ["src/play/testferrycars", `${HOME}/testferrycars`],
    ["src/play/ferrycars.test", `${HOME}/crossing.test`],
  ],
  beside: [["src/play/ferrywait.json", `${HOME}/rules.json`]],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
