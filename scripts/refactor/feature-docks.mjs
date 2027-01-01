// Part X12 of the refactor of Crime or Die: the docks go to their folder, so who works a crane or a forklift and what hangs on it. All layers
// and their tests in one run. How to run it, and what to look at after: README.md in this folder. What a feature is, and what stays where it
// is: docs/crime-or-die/refactor/moving-a-feature.md.
//
// By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists. And
// `icons.tsx`: its pictures were a part of a list in `designer/wheelsigns.tsx`, and no declaration that can move.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/docks";

export const PLAN = planOf({
  name: "X12, the docks",
  files: [
    ["src/play/rigs", `${HOME}/rules`],
    ["src/play/machines", `${HOME}/player`],
    ["src/play/actions/docks", `${HOME}/actions`],
    ["src/room/wire/cranes", `${HOME}/wire`],
    ["src/room/mirror/cranes", `${HOME}/page`],
    // The tests. The last three are about more than one layer.
    ["src/play/liftable.test", `${HOME}/rules.test`],
    ["src/play/machinesteps.test", `${HOME}/player.test`],
    ["src/play/machines.test", `${HOME}/machines.test`],
    ["src/room/rigs.test", `${HOME}/rigs.test`],
    ["src/room/lifts.test", `${HOME}/lifts.test`],
  ],
  moves: [
    {
      from: "src/play/rigs",
      to: `${HOME}/types`,
      about:
        "What others may know of the docks: what the page of somebody says of their crane or their forklift.",
      names: ["Rig"],
    },
    {
      from: "src/room/tempo",
      to: "src/play/track",
      about:
        "Where something is between two messages that tell of it. In here, because the page of a feature takes values from `play` and not from `room`.",
      names: ["Sample", "Track", "mix", "mixTurn", "curve"],
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
