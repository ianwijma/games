// Part X18 of the refactor of Crime or Die: fire and the fire brigade go to their folder, all layers and their tests in one run. How to run it,
// and what to look at after: README.md in this folder. What a feature is, and what stays where it is:
// docs/crime-or-die/refactor/moving-a-feature.md.
//
// **What everybody asks stays:** who runs around on fire, all fire on the ground in one list, and where the flame of a flamethrower ends
// (`play/town/fire.ts`), the fire of a bottle (`play/shells.ts`), how an engine gets there (`traffic/brigade.ts`), what the street sees of a
// building that burns and its light (`draw/burning.ts`), and the one voice of all that burns (`sound/hums/fire.ts`). The fire on the ground
// in a message is of the weapons as much as of the buildings, so that stays too, as `room/wire/pools.ts`.
//
// By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/fire";

export const PLAN = planOf({
  name: "X18, fire and the fire brigade",
  files: [
    ["src/play/fires", `${HOME}/rules`],
    ["src/play/spread", `${HOME}/rules-spread`],
    ["src/play/hoses", `${HOME}/rules-hoses`],
    ["src/room/hear/fires", `${HOME}/host`],
    ["src/room/mirror/fires", `${HOME}/page`],
    ["src/draw/brigade", `${HOME}/draw`],
    ["src/sound/hums/hoses", `${HOME}/sound`],
    // What is left there is only the fire on the ground.
    ["src/room/wire/fire", "src/room/wire/pools"],
    // The tests, and their helpers: buildings of paper. Of one layer first.
    ["src/play/testfire", `${HOME}/testfire`],
    ["src/play/testhoses", `${HOME}/testhoses`],
    ["src/play/town/fire.test", `${HOME}/rules.test`],
    ["src/play/spreading.test", `${HOME}/rules-spread.test`],
    ["src/play/hosing.test", `${HOME}/rules-hoses.test`],
    ["src/room/firepage.test", `${HOME}/page.test`],
    // In a real city, and about more than one layer.
    ["src/play/spread.test", `${HOME}/building.test`],
    ["src/play/hoses.test", `${HOME}/inside.test`],
    ["src/play/fire.test", `${HOME}/engine.test`],
    ["src/room/spread.test", `${HOME}/together.test`],
  ],
  beside: [
    ["src/play/spreading.json", `${HOME}/rules-spread.json`],
    ["src/play/hosing.json", `${HOME}/rules-hoses.json`],
  ],
  moves: [
    {
      from: "src/play/effects",
      to: `${HOME}/types`,
      about: "What others may know of fire: a tree or a wreck that burns, and where a hose lies.",
      names: ["Fire"],
    },
    { from: "src/play/hoses", to: `${HOME}/types`, names: ["HoseLine"] },
    {
      from: "src/room/wire/fire",
      to: `${HOME}/wire`,
      about:
        "Trees that burn, the water on its way to a fire, and the hoses of who goes into a building, in a message.",
      names: [
        ...["MOST_BENDS", "packFires", "packJets", "packHoses"],
        ...["readFires", "readJets", "readHoses", "hearFires", "FIRES", "JETS", "HOSES"],
      ],
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
