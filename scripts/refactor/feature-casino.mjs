// Part X05 of the refactor of Crime or Die: the casino house goes to its folder, so who sits where, who sees that somebody cheats, who is not
// welcome any more, what each of them has on a table, and the luck of a day. All layers and their tests in one run. How to run it, and what to
// look at after: README.md in this folder. What a feature is, and what stays where it is: docs/crime-or-die/refactor/moving-a-feature.md.
//
// The games themselves stay in `casino/` and `designer/`, with their lists, and so does all that an arcade uses too: `house`, `seats`,
// `moments`, `takings` and `stools`. By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json` and the
// documents, which the run lists. `icons.tsx`, because its pictures are a part of a list in `designer/wheelsigns.tsx`. And
// `designer/casinoeyes.tsx` with its sheet, that becomes `hud.tsx`: a glob in `room/boardparts.test.ts` finds it at its new place and not at
// the old one, and then the program stops.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/casino";
const ABOUT =
  "What others may know of the casino house: where somebody sits, and what they see of who works there.";

export const PLAN = planOf({
  name: "X05, the casino house",
  files: [
    ["src/play/casinos", `${HOME}/rules`],
    ["src/casino/eyes", `${HOME}/rules-eyes`],
    ["src/play/indoors/playing", `${HOME}/player`],
    ["src/play/actions/casino", `${HOME}/actions`],
    ["src/room/wire/casino", `${HOME}/wire`],
    ["src/room/hear/casino", `${HOME}/host`],
    ["src/room/mirror/casino", `${HOME}/page`],
    // The tests and their helper: of one layer first, and then of more than one. The games and their screens use that helper too.
    ["src/play/testcasino", `${HOME}/testcasino`],
    ["src/play/casinos.test", `${HOME}/rules.test`],
    ["src/casino/eyes.test", `${HOME}/rules-eyes.test`],
    ["src/play/indoors/playing.test", `${HOME}/player.test`],
    ["src/room/wire/casino.test", `${HOME}/wire.test`],
    ["src/designer/casinoeyes.test", `${HOME}/hud.test`],
    ["src/play/casinoevening.test", `${HOME}/evening.test`],
    ["src/room/casinomoney.test", `${HOME}/money.test`],
    ["src/room/casino.test", `${HOME}/friends.test`],
    ["src/room/cheats.test", `${HOME}/cheats.test`],
  ],
  beside: [["src/play/casinoevening.json", `${HOME}/evening.json`]],
  moves: [
    { from: "src/play/casinos", to: `${HOME}/types`, about: ABOUT, names: ["Sits"] },
    { from: "src/casino/eyes", to: `${HOME}/types`, names: ["Watched"] },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
