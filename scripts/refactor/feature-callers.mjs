// Part X04 of the refactor of Crime or Die: who walks between the street and the shops goes to its folder. How to run it, and what to look
// at after: README.md in this folder. `feature-races.mjs` is the example for a feature with all layers. This one has three of them: the
// rules, what the owner's device does with a report, and what a page sends and hears.
//
// All three went through their lists already, so nothing in here is more than a move. What is in a shop stays in `shops/`, also the types
// `Caller` and `Leaver`. By hand, in the commits after it: the paths in comments, `structure.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/callers";

export const PLAN = planOf({
  name: "X04, who walks between the street and the shops",
  files: [
    ["src/play/callers", `${HOME}/rules`],
    ["src/room/hear/callers", `${HOME}/host`],
    ["src/room/mirror/callers", `${HOME}/page`],
    // The tests, and their helper.
    ["src/play/testcallers", `${HOME}/testcallers`],
    ["src/play/callers.test", `${HOME}/rules.test`],
    // About more than one layer: a real street, with the pages of two players.
    ["src/room/panic.test", `${HOME}/panic.test`],
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
