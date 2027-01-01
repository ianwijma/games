// Part X14 of the refactor of Crime or Die: the helicopters go to their folder, that of the police with its light and that of the army with
// its gun. All layers and their tests in one run. How to run it, and what to look at after: README.md in this folder. What a feature is, and
// what stays where it is: docs/crime-or-die/refactor/moving-a-feature.md.
//
// By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/helicopters";

export const PLAN = planOf({
  name: "X14, the helicopters",
  files: [
    ["src/play/chopper", `${HOME}/rules`],
    ["src/play/gunship", `${HOME}/rules-gun`],
    ["src/room/mirror/helicopter", `${HOME}/page`],
    ["src/room/wire/air", `${HOME}/wire`],
    ["src/room/hear/helicopters", `${HOME}/host`],
    ["src/draw/helicopters", `${HOME}/draw`],
    ["src/draw/mapmarks/helicopters", `${HOME}/marks`],
    ["src/sound/hums/helicopters", `${HOME}/sound`],
    // The tests, and their helper: an empty sky.
    ["src/play/testair", `${HOME}/testair`],
    ["src/play/choppersteps.test", `${HOME}/rules.test`],
    ["src/play/gunshipsteps.test", `${HOME}/rules-gun.test`],
    ["src/draw/chopper.test", `${HOME}/draw.test`],
    ["src/sound/rotor.test", `${HOME}/sound.test`],
    // In a real street, and about more than one layer.
    ["src/play/overhead.test", `${HOME}/overhead.test`],
    ["src/play/chopper.test", `${HOME}/chase.test`],
    ["src/play/gunship.test", `${HOME}/gunship.test`],
  ],
  moves: [
    {
      from: "src/play/chopper",
      to: `${HOME}/types`,
      about:
        "What others may know of a helicopter: where it flies, where its light is, and what its gun does.",
      names: ["Flying"],
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
