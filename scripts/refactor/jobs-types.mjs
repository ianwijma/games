// Part X03 of the refactor of Crime or Die, right before the jobs go into their folder: the last types that others know of them come together in
// `play/jobsight.ts`, that becomes `types.ts` there. `types` takes nothing from another file of its feature, so what it needs comes along. How
// to run it: README.md in this folder.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const TO = "src/play/jobsight";

export const PLAN = planOf({
  name: "X03, the types of the jobs together",
  moves: [
    { from: "src/play/boxyards", to: TO, names: ["CLUES", "Clue"] },
    { from: "src/play/jobcard", to: TO, names: ["Haunt", "Who"] },
    { from: "src/play/givers", to: TO, names: ["Giver", "Today"] },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
