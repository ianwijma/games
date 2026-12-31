// Part X0 of the refactor of Crime or Die: the boat races go to their folder, all layers and their tests in one run. How to run it, and
// what to look at after: README.md in this folder. It is also the example for the features that follow.
//
// By then every layer is a file of its own and goes through its list, so nothing in here is more than a move. What others may know of a
// race goes to `types`. Every import in the game is written new, also in tests and scenes, and the pins and the style sheet go along. By
// hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists. And
// `icons.tsx`: its picture was a part of a list in `designer/wheelsigns.tsx`, and no declaration that can move.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/races";
/** The colours that both maps use too. Those marks stay in `draw/` until part F6. */
const COLOURS = ["LIGHT", "NEXT", "PALE", "DARK", "FOE"];

export const PLAN = planOf({
  name: "X0, the boat races",
  files: [
    ["src/play/races", `${HOME}/rules`],
    ["src/play/course", `${HOME}/rules-course`],
    ["src/play/world/racing", `${HOME}/player`],
    ["src/play/actions/races", `${HOME}/actions`],
    ["src/room/wire/race", `${HOME}/wire`],
    ["src/room/hear/race", `${HOME}/host`],
    ["src/room/mirror/races", `${HOME}/page`],
    ["src/sound/races", `${HOME}/sound`],
    ["src/room/race", `${HOME}/hud`],
    // The tests, and their helper.
    ["src/play/testrace", `${HOME}/testrace`],
    ["src/play/racephases.test", `${HOME}/rules.test`],
    ["src/play/races.test", `${HOME}/sailing.test`],
    ["src/room/races.test", `${HOME}/host.test`],
    ["src/room/racepage.test", `${HOME}/page.test`],
    ["src/draw/races.test", `${HOME}/draw.test`],
    ["src/room/race.test", `${HOME}/hud.test`],
  ],
  beside: [
    ["src/room/race.css", `${HOME}/hud.css`],
    ["src/play/racephases.json", `${HOME}/rules.json`],
    ["src/draw/races.json", `${HOME}/draw.json`],
  ],
  moves: [
    {
      from: "src/play/races",
      to: `${HOME}/types`,
      about:
        "What others may know of a boat race: what a page has to show of it, and where the lap runs.",
      names: [
        ...["RACES", "RaceKind", "RACE_ASKS", "RaceAsk", "RacePhase", "MEDALS", "Medal"],
        "RaceSight",
      ],
    },
    { from: "src/play/course", to: `${HOME}/types`, names: ["Spot", "Mark", "Course"] },
    {
      from: "src/draw/races",
      to: `${HOME}/draw`,
      about:
        "A boat race on the water: the ring and the line where it begins, the way round the next buoy, and an arrow to it.",
      names: ["SEEN", "UP", "arrow", "line", "round", "drawRace", "RACES"],
    },
    {
      from: "src/draw/races",
      to: "src/draw/racecolours",
      about: "The colours of a boat race, on the water and on both maps.",
      names: COLOURS,
    },
  ],
  exports: ["LIGHT", "PALE"].map((name) => ({
    ...{ file: "src/draw/racecolours", name },
    why: "The race draws with it, and so do the marks on both maps.",
  })),
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
