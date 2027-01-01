// Part X25 of the refactor of Crime or Die: safehouses go to their folder, so how somebody comes home, what they do in there, and the doors
// at the water, with all layers and tests in one run. How to run it, and what to look at after: README.md in this folder. What a feature is,
// and what stays where it is: docs/crime-or-die/refactor/moving-a-feature.md.
//
// Every layer goes through its list by then, so nothing in here is more than a move. The building stays, `shops/den.ts` and `draw/den.ts`:
// every shop is furnished and drawn there, and half of the game asks where its spots are. So do the upgrades, `play/upgrades.ts`, and where a
// day begins, `play/homes.ts`. What the buyers of boats ask of the water too goes to a small file in `play/`.
// By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/safehouses";

export const PLAN = planOf({
  name: "X25, safehouses",
  files: [
    ["src/play/waterdoor", `${HOME}/rules`],
    ["src/play/world/safehouse", `${HOME}/player`],
    ["src/play/actions/safehouses", `${HOME}/actions`],
    ["src/play/places/safehouses", `${HOME}/places`],
    ["src/draw/mapmarks/safehouses", `${HOME}/marks`],
    ["src/draw/waterdoor", `${HOME}/draw`],
    // The tests, and their helper. The last one is about more than one layer: out of a boat, in at the hatch, and out again.
    ["src/play/testdens", `${HOME}/testdens`],
    ["src/play/hatches.test", `${HOME}/rules.test`],
    ["src/play/town/hatches.test", `${HOME}/hatches.test`],
    ["src/play/safehouse.test", `${HOME}/player.test`],
    ["src/play/ladder.test", `${HOME}/ladder.test`],
    ["src/draw/waterdoor.test", `${HOME}/draw.test`],
    ["src/play/waterdoor.test", `${HOME}/visit.test`],
  ],
  moves: [
    {
      from: "src/play/waterdoor",
      to: `${HOME}/types`,
      about:
        "All that others may know of a safehouse: where its door at the water is, and whose it is.",
      names: ["WaterDoor"],
    },
    {
      from: "src/play/waterdoor",
      to: "src/play/waterside",
      about:
        "What somebody asks of the water who looks for a spot beside it: where boats lie, what is wet, what is in the way, and where you step off.",
      names: ["Shore"],
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
