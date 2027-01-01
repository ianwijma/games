// Part X31 of the refactor of Crime or Die: who buys what somebody stole, and the cars that somebody wants today, go to their folder: all layers
// and their tests in one run. How to run it, and what to look at after: README.md in this folder. What a feature is, and what stays where it is:
// docs/crime-or-die/refactor/moving-a-feature.md.
//
// Every layer is a file of its own by then and goes through its list, so nothing in here is more than a move. What others ask of them goes to
// four small files: a mat (`play/pads.ts`), which cars there can be on a list (`play/models.ts`), what a wanted one is called in the town
// (`play/wished.ts`, the twin of `play/aimed.ts`), and when a car in the press is not drawn any more (`draw/pressed.ts`).
// By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json`, the documents, and two pictures, because each is
// a part of a list: that of the button, in `designer/wheelsigns.tsx`, and that of the app, in `designer/phone.tsx`.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/dealers";

export const PLAN = planOf({
  name: "X31, buyers and wanted cars",
  files: [
    ["src/play/dealers", `${HOME}/rules`],
    ["src/play/wanted", `${HOME}/rules-wanted`],
    ["src/play/docks", `${HOME}/rules-docks`],
    ["src/play/world/selling", `${HOME}/player`],
    ["src/play/actions/dealers", `${HOME}/actions`],
    ["src/play/places/dealers", `${HOME}/places`],
    ["src/room/hear/dealers", `${HOME}/host`],
    ["src/room/round/wanted", `${HOME}/round`],
    ["src/room/mirror/dealers", `${HOME}/page`],
    ["src/draw/dealers", `${HOME}/draw`],
    ["src/draw/mapmarks/dealers", `${HOME}/marks`],
    ["src/room/boardparts/crime", `${HOME}/hud`],
    ["src/room/apps/dealers", `${HOME}/app`],
    ["src/room/wanted", `${HOME}/app-cards`],
    // The tests, and their helper.
    ["src/play/testdealers", `${HOME}/testdealers`],
    ["src/play/offers.test", `${HOME}/rules.test`],
    ["src/play/wanted.test", `${HOME}/rules-wanted.test`],
    ["src/play/boatbuyers.test", `${HOME}/rules-docks.test`],
    ["src/play/selling.test", `${HOME}/player.test`],
    ["src/room/soldpage.test", `${HOME}/page.test`],
    ["src/room/wantedround.test", `${HOME}/round.test`],
    ["src/draw/wanted.test", `${HOME}/draw.test`],
    // Those about one thing that they do: where they are, in a harbour on paper and in real cities, a car that is sold, and the money of it.
    ["src/play/mats.test", `${HOME}/mats.test`],
    ["src/play/chopmats.test", `${HOME}/chopmats.test`],
    ["src/play/dealers.test", `${HOME}/harbour.test`],
    ["src/play/docks.test", `${HOME}/piers.test`],
    ["src/play/town/boatpads.test", `${HOME}/boatpads.test`],
    ["src/play/dealervisits.test", `${HOME}/visits.test`],
    ["src/play/town/soldcars.test", `${HOME}/sold.test`],
    ["src/room/soldonce.test", `${HOME}/money.test`],
  ],
  moves: [
    {
      from: "src/play/dealers",
      to: "src/play/pads",
      about:
        "A mat on the ground or on the water where somebody buys what was stolen: what the town, the maps, the drawing and the jobs know of it. Who buys there, and what they pay, is in `features/dealers/`.",
      names: ["Dealer", "Pad", "MAT", "CLOSE", "CUBE"],
    },
    {
      from: "src/play/wanted",
      to: `${HOME}/types`,
      about: "What others know of the cars that somebody wants today: the list, and one car on it.",
      names: ["WantedCar", "Wanted"],
    },
    {
      from: "src/play/wanted",
      to: "src/play/models",
      about:
        "Which cars there can be on a list, and what players call them: for the ones that somebody wants today (`features/dealers/`) and for everybody's own hit list (`features/hitlist/`).",
      names: ["KINDS", "MODELS", "labelOf"],
    },
    {
      from: "src/play/wanted",
      to: "src/play/wished",
      about:
        "What a parked car is called in the town that somebody wants today, in `Loose.from`, and how big the circle is that it stands in. What is wanted is in `features/dealers/`.",
      names: ["AROUND", "wishOf", "whichOf"],
    },
    {
      from: "src/draw/dealers",
      to: "src/draw/pressed",
      about:
        "When a car in the press is a cube, so nobody draws the car itself any more. The press is in `features/dealers/`.",
      names: ["isCube"],
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
