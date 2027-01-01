// Part X07 of the refactor of Crime or Die: the container ships go to their folder, with their sailors, how one is lost, what they look like and
// their alarm, all layers in one run. How to run it, and what to look at after: README.md in this folder. What a feature is, and what stays
// where it is: docs/crime-or-die/refactor/moving-a-feature.md.
//
// What others ask about a ship stays in `play/`: what one is (`vessel.ts`), the decks of all boats (`decks.ts`), how far one is lost
// (`shipwreck.ts`, that gets `bobs` here), and who stands on it (`shipdeck.ts`). So does jumping from boat to boat, `world/hopping.ts`.
//
// By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/ships";

export const PLAN = planOf({
  name: "X07, the container ships",
  files: [
    ["src/play/ships", `${HOME}/rules`],
    ["src/play/crew", `${HOME}/rules-crew`],
    ["src/play/spills", `${HOME}/rules-spills`],
    ["src/play/world/ondeck", `${HOME}/player`],
    ["src/play/actions/ships", `${HOME}/actions`],
    ["src/play/places/ships", `${HOME}/places`],
    ["src/room/hear/ships", `${HOME}/host`],
    ["src/room/mirror/ships", `${HOME}/page`],
    ["src/draw/ships", `${HOME}/draw`],
    ["src/draw/ship", `${HOME}/draw-hull`],
    ["src/draw/spill", `${HOME}/draw-wreck`],
    ["src/draw/mapmarks/ships", `${HOME}/marks`],
    ["src/sound/hums/alarm", `${HOME}/sound`],
    // The tests, and their helper: a sea of paper. Of one layer first.
    ["src/play/testships", `${HOME}/testships`],
    ["src/play/shiprules.test", `${HOME}/rules.test`],
    ["src/play/crewrules.test", `${HOME}/rules-crew.test`],
    ["src/play/spillrules.test", `${HOME}/rules-spills.test`],
    ["src/play/ondeck.test", `${HOME}/player.test`],
    ["src/play/shipvisits.test", `${HOME}/visits.test`],
    ["src/draw/ships.test", `${HOME}/draw.test`],
    ["src/draw/spill.test", `${HOME}/draw-hull.test`],
    ["src/sound/alarm.test", `${HOME}/sound.test`],
    // Then those in a real city, and those for more than one player.
    ["src/play/ships.test", `${HOME}/sailing.test`],
    ["src/play/crew.test", `${HOME}/crew.test`],
    ["src/play/spills.test", `${HOME}/lost.test`],
    ["src/room/ships.test", `${HOME}/together.test`],
    ["src/room/crew.test", `${HOME}/crew-together.test`],
  ],
  moves: [
    {
      from: "src/play/ships",
      to: `${HOME}/types`,
      about: "What a player knows of the ships: a way on board.",
      names: ["Way"],
    },
    // The depths, the street and the picture of every loose car ask it too.
    { from: "src/play/spills", to: "src/play/shipwreck", names: ["bobs"] },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
