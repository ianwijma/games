// Part X06 of the refactor of Crime or Die: the big door of a warehouse, and supplies out of a yard onto a truck, go to their folder. How
// to run it, and what to look at after: README.md in this folder. What a feature is, and what stays where it is:
// docs/crime-or-die/refactor/moving-a-feature.md.
//
// By then every layer is a file of its own and goes through its list, so nothing in here is more than a move. The building stays in `shops/`,
// as that of a bank does: every building is furnished there, and the jobs ask it too. `room/stock.test.ts` stays as well: it goes from a
// yard to who buys it, so it is about two features. By hand, in the commits after it: the paths in comments, `structure.json`,
// `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/warehouses";

export const PLAN = planOf({
  name: "X06, warehouses",
  files: [
    ["src/play/warehouses", `${HOME}/rules`],
    ["src/play/stock", `${HOME}/rules-stock`],
    ["src/play/indoors/gates", `${HOME}/player`],
    ["src/play/actions/warehouses", `${HOME}/actions`],
    ["src/play/places/warehouses", `${HOME}/places`],
    ["src/room/hear/crime", `${HOME}/host`],
    ["src/room/mirror/warehouses", `${HOME}/page`],
    // The tests, and their helper. The last three are about more than one layer: a real yard, a real hall, and one in a room.
    ["src/play/testwarehouse", `${HOME}/testwarehouse`],
    ["src/play/warehouses.test", `${HOME}/rules.test`],
    ["src/play/loading.test", `${HOME}/player.test`],
    ["src/room/loadingpage.test", `${HOME}/page.test`],
    ["src/play/yard.test", `${HOME}/yard.test`],
    ["src/play/warehouse.test", `${HOME}/visit.test`],
    ["src/room/warehouse.test", `${HOME}/reload.test`],
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
