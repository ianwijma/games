// Part X30 of the refactor of Crime or Die: the garage of the team and what is built into its cars go to their folder: all layers and their tests
// in one run. How to run it, and what to look at after: README.md in this folder. What a feature is, and what stays where it is:
// docs/crime-or-die/refactor/moving-a-feature.md.
//
// Only whole files: each layer was cut out by hand before this, because what goes needs what stays. `play/garage.ts` and `play/tuning.ts` stay:
// what is for sale, what a car of the team is called, and what a step of nitro or tyres costs and does, half of the game asks. What goes is
// what happens to those cars in a round, the tank that empties and fills, and who drives with one.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/garages";

export const PLAN = planOf({
  name: "X30, garages and tuning",
  files: [
    ["src/play/garagerules", `${HOME}/rules`],
    ["src/play/nitrotank", `${HOME}/rules-tank`],
    ["src/play/world/nitro", `${HOME}/player`],
    ["src/play/places/garages", `${HOME}/places`],
    ["src/room/hear/garage", `${HOME}/host`],
    ["src/room/round/garage", `${HOME}/round`],
    ["src/draw/kept", `${HOME}/draw`],
    ["src/draw/mapmarks/garages", `${HOME}/marks`],
    // The tests.
    ["src/play/garage.test", `${HOME}/rules.test`],
    ["src/play/nitro.test", `${HOME}/player.test`],
    ["src/room/garageround.test", `${HOME}/round.test`],
    ["src/draw/kept.test", `${HOME}/draw.test`],
    // Those about more than one layer: on a real street, the money of a deal, and what a friend sees of the flames.
    ["src/play/tuning.test", `${HOME}/tuning.test`],
    ["src/room/garagemoney.test", `${HOME}/money.test`],
    ["src/room/nitro.test", `${HOME}/friend.test`],
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
