// Part X23 of the refactor of Crime or Die: driving into buildings goes to its folder. How to run it, and what to look at after: README.md in
// this folder. What a feature is, and what stays where it is: docs/crime-or-die/refactor/moving-a-feature.md.
//
// By then the rules are a system and both drawers have their line, so nothing in here is more than a move. What goes is who makes a hole, and
// who draws it. What is left of a building with a hole in it is a question about that building, and everybody indoors asks it: so
// `play/nearby/`, `play/bites.ts` and `play/indoors/holes.ts` stay. By hand, in the commits after it: the paths in comments,
// `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/drivein";

export const PLAN = planOf({
  name: "X23, driving into buildings",
  files: [
    ["src/play/town/walls", `${HOME}/rules`],
    ["src/draw/fronts", `${HOME}/draw`],
    ["src/draw/bites", `${HOME}/draw-bites`],
    ["src/draw/room/holes", `${HOME}/draw-holes`],
    // The tests. The last two drive into real shops: alone, and with a friend who looks on.
    ["src/play/town/walls.test", `${HOME}/rules.test`],
    ["src/draw/bites.test", `${HOME}/draw-bites.test`],
    ["src/draw/room.test", `${HOME}/draw-holes.test`],
    ["src/play/drivein.test", `${HOME}/visit.test`],
    ["src/room/drivein.test", `${HOME}/friends.test`],
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
