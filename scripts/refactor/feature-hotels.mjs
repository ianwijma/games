// Part X27 of the refactor of Crime or Die: renting a room of a hotel, and the doors that are open for somebody, go to their folder. How to
// run it, and what to look at after: README.md in this folder. What a feature is, and what stays where it is:
// docs/crime-or-die/refactor/moving-a-feature.md.
//
// By then both layers are files of their own and go through their lists, so nothing in here is more than a move. The building stays in
// `shops/`, as that of a bank does: every building is furnished there. By hand, in the commits after it: the paths in comments,
// `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/hotels";

export const PLAN = planOf({
  name: "X27, the rooms of a hotel",
  files: [
    ["src/play/indoors/rooms", `${HOME}/player`],
    ["src/play/indoors/rooms.test", `${HOME}/player.test`],
    ["src/play/places/hotels", `${HOME}/places`],
    // About more than one layer: from the street to a room, with the lift and the stairs.
    ["src/play/hotels.test", `${HOME}/visit.test`],
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
