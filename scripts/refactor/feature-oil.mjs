// Part X08 of the refactor of Crime or Die: the oil on the sea goes to its folder, all layers and their tests in one run. How to run it, and
// what to look at after: README.md in this folder. What a feature is, and what stays where it is:
// docs/crime-or-die/refactor/moving-a-feature.md.
//
// Every layer goes through its list by then, so nothing in here is more than a move. What the ships, the light and the sound ask of one patch
// is in `play/slick.ts` already, and that stays. So does its part of the wire: it shares a byte with the rafts.
// By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/oil";

export const PLAN = planOf({
  name: "X08, the oil on the sea",
  files: [
    ["src/play/oil", `${HOME}/rules`],
    ["src/room/mirror/oil", `${HOME}/page`],
    ["src/draw/oil", `${HOME}/draw`],
    // The tests, and their helper. Who lights it, `play/oillit.test.ts`, is about weapons and stays.
    ["src/play/testoil", `${HOME}/testoil`],
    ["src/play/oil.test", `${HOME}/rules.test`],
    ["src/play/oilfire.test", `${HOME}/burning.test`],
    ["src/draw/oil.test", `${HOME}/draw.test`],
  ],
  beside: [["src/draw/oil.json", `${HOME}/draw.json`]],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
