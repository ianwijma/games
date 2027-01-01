// Part X16 of the refactor of Crime or Die: hiding in a big bin goes to its folder. How to run it, and what to look at after: README.md in
// this folder. `feature-races.mjs` is the example for a feature with all layers. This is one for a small feature: two files and their tests.
//
// Both went through their lists already, so nothing in here is more than a move. What others ask about it stays where it is: `binned` of
// somebody who plays, how somebody in a bin stands on the wire, and how they are drawn. By hand, in the commits after it: the paths in
// comments, `structure.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/bins";

export const PLAN = planOf({
  name: "X16, hiding in bins",
  files: [
    ["src/play/bins", `${HOME}/player`],
    ["src/play/actions/bins", `${HOME}/actions`],
    ["src/play/hideout.test", `${HOME}/player.test`],
    // About more than one layer: the buttons, sitting in there, and what the police make of it.
    ["src/play/bins.test", `${HOME}/hiding.test`],
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
