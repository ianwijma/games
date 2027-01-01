// Part X10 of the refactor of Crime or Die: the loose boats, and what somebody who plays does with one, go to their folder. How to run it, and
// what to look at after: README.md in this folder. What a feature is, and what stays where it is:
// docs/crime-or-die/refactor/moving-a-feature.md.
//
// By then every layer is a file of its own and goes through its list, so nothing in here is more than a move. What others ask about boats stays
// in `play/`: what lies at a pier (`town/boats.ts`, `marinas.ts`), how every boat goes and where somebody steps off (`afloat.ts`), what a ship
// is (`vessel.ts`), and getting in (`world/boarding.ts`). So does the helper `town/testsea.ts`: the rafts use it too. `room/boats.test.ts` and
// `room/waterpage.test.ts` stay as well: they are about piers, rafts and the garage too.
//
// By hand, in the commits after it: `icons.tsx`, the paths in comments, `structure.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/boats";

export const PLAN = planOf({
  name: "X10, the boats",
  files: [
    ["src/play/boats", `${HOME}/rules`],
    ["src/play/world/mooring", `${HOME}/player`],
    ["src/play/actions/boats", `${HOME}/actions`],
    ["src/play/places/boats", `${HOME}/places`],
    ["src/room/hear/boats", `${HOME}/host`],
    ["src/room/mirror/boats", `${HOME}/page`],
    ["src/draw/mapmarks/boats", `${HOME}/marks`],
    // The tests: of the rules, of each thing that somebody does, and for more than one player.
    ["src/play/town/looseboats.test", `${HOME}/rules.test`],
    ["src/play/town/waves.test", `${HOME}/waves.test`],
    ["src/play/boatwheel.test", `${HOME}/wheel.test`],
    ["src/play/helm.test", `${HOME}/helm.test`],
    ["src/play/mooring.test", `${HOME}/mooring.test`],
    ["src/play/hopping.test", `${HOME}/hopping.test`],
    ["src/room/boatwanted.test", `${HOME}/together.test`],
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
