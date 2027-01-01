// Part X06 of the refactor of Crime or Die: the big door of a warehouse, and supplies out of a yard onto a truck, go to their folder. How
// to run it, and what to look at after: README.md in this folder. What a feature is, and what stays where it is:
// docs/crime-or-die/refactor/moving-a-feature.md.
//
// The building stays in `shops/`, as that of a bank does: every building is furnished there, and the jobs ask it too. By hand, in the
// commits after it: the paths in comments, `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/warehouses";

export const PLAN = planOf({
  name: "X06, warehouses",
  files: [
    ["src/play/stock", `${HOME}/rules-stock`],
    ["src/play/indoors/gates", `${HOME}/player`],
    ["src/play/actions/warehouses", `${HOME}/actions`],
    ["src/play/places/warehouses", `${HOME}/places`],
    ["src/room/hear/crime", `${HOME}/host`],
    ["src/play/warehouse.test", `${HOME}/visit.test`],
    ["src/room/warehouse.test", `${HOME}/reload.test`],
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
