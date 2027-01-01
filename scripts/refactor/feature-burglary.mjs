// Part X02 of the refactor of Crime or Die: breaking into the rooms of a hotel goes to its folder, all layers and their tests in one run.
// How to run it, and what to look at after: README.md in this folder. What a feature is, and what stays where it is:
// docs/crime-or-die/refactor/moving-a-feature.md.
//
// By then every layer is a file of its own and goes through its list, so nothing in here is more than a move. The rooms that are open for
// somebody, and kicking a door in, stay in `play/indoors/rooms.ts`: renting one is of the hotels. By hand, in the commits after it: the
// paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists. And `designer/roomhaul.tsx`, that becomes
// `hud.tsx`: a glob in `room/boardparts.test.ts` finds it at its new place and not at the old one, and then the program stops.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/burglary";
const ABOUT =
  "What others may know of breaking into the rooms of a hotel: what somebody can do at a door, and what came of a room.";

export const PLAN = planOf({
  name: "X02, breaking into the rooms of a hotel",
  files: [
    ["src/play/burglary", `${HOME}/rules`],
    ["src/play/indoors/breaking", `${HOME}/player`],
    ["src/room/hear/burglary", `${HOME}/host`],
    ["src/room/mirror/burglary", `${HOME}/page`],
    // The tests, and their helper. The last one is about more than one layer: a real motel, with the pages of two players.
    ["src/play/testburglary", `${HOME}/testburglary`],
    ["src/play/burglary.test", `${HOME}/rules.test`],
    ["src/play/indoors/breaking.test", `${HOME}/player.test`],
    ["src/room/burglary.test", `${HOME}/motel.test`],
  ],
  beside: [["src/play/burglary.json", `${HOME}/rules.json`]],
  moves: [
    {
      from: "src/play/loot",
      to: `${HOME}/types`,
      about: ABOUT,
      names: ["LOOT", "LootName", "Haul"],
    },
    { from: "src/play/indoors", to: `${HOME}/types`, names: ["Break"] },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
