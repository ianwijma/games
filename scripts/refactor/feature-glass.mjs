// Part X20 of the refactor of Crime or Die: shop windows that break go to their folder. How to run it, and what to look at after: README.md in
// this folder. What a feature is, and what stays where it is: docs/crime-or-die/refactor/moving-a-feature.md.
//
// By then the rules are a system and the bottle is one of them, so nothing in here is more than a move. What goes is who breaks a shop window,
// and what comes in through it. How anything breaks and what that pays (`play/town/rubble.ts`), the marks that it leaves (`play/mess.ts`,
// `draw/mess.ts`), what is left of a building (`draw/room/broken.ts`) and the reports about it (`room/hear/breaking.ts`) are the floor that
// everything in the game falls on: those stay. So does `room/glass.test.ts`, that is half about grenades. By hand, in the commits after it: the
// paths in comments, `test-times.json`, `structure.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/glass";

export const PLAN = planOf({
  name: "X20, shop windows that break",
  files: [
    ["src/play/shards", `${HOME}/rules`],
    ["src/play/indoors/windows", `${HOME}/player`],
    // The tests. The last one blows up real shops, with a friend who looks on.
    ["src/play/shards.test", `${HOME}/rules.test`],
    ["src/play/bottle.test", `${HOME}/bottle.test`],
    ["src/play/indoors/windows.test", `${HOME}/player.test`],
    ["src/room/shards.test", `${HOME}/street.test`],
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
