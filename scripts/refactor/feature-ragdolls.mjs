// Part X21 of the refactor of Crime or Die: the ragdolls go to their folder, so who is a limp body now, how that body falls, and what it
// bleeds. How to run it, and what to look at after: README.md in this folder. What a feature is, and what stays where it is:
// docs/crime-or-die/refactor/moving-a-feature.md.
//
// Only whole files, and only rules: a page has the same class as the town, and it is drawn by who draws people. What others ask of a limp body
// was taken out before, by hand: `play/limp.ts`. One body, `ragdoll.ts`, had no imports at all, and the program cannot take something out of such
// a file. When a town asks its ragdolls something is a test of the town: `play/townlimp.test.ts` stays there.
// By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/ragdolls";

export const PLAN = planOf({
  name: "X21, the ragdolls",
  files: [
    ["src/play/dolls", `${HOME}/rules`],
    ["src/play/ragdoll", `${HOME}/rules-body`],
    // The tests, and their street of paper: who is one, one body by itself, and two pages that see the same one.
    ["src/play/testdolls", `${HOME}/testdolls`],
    ["src/play/dolls.test", `${HOME}/rules.test`],
    ["src/play/ragdoll.test", `${HOME}/rules-body.test`],
    ["src/room/dolls.test", `${HOME}/together.test`],
  ],
  beside: [["src/play/dolls.json", `${HOME}/rules.json`]],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
