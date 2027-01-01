// Part X26 of the refactor of Crime or Die: bringing cash to a teller of a bank, or to the pig of a safehouse, goes to its folder with all of
// its layers and tests. How to run it, and what to look at after: README.md in this folder. `feature-races.mjs` is the example.
//
// Every layer is a file of its own and goes through its list, so nothing in here is more than a move. It has no `types`: nobody else names a
// type of it. The building stays where it is, `shops/bank.ts`, `shops/bankplans.ts` and `draw/bankthings.ts`: the floors of all shops, the
// jobs and the cash van ask for it. By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json`, and
// `icons.tsx`, because its picture is a part of a list in `designer/wheelsigns.tsx`.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/banks";

export const PLAN = planOf({
  name: "X26, banks",
  files: [
    ["src/play/banks", `${HOME}/rules`],
    ["src/play/indoors/tellers", `${HOME}/player`],
    ["src/play/actions/banks", `${HOME}/actions`],
    ["src/play/places/banks", `${HOME}/places`],
    ["src/room/mirror/banks", `${HOME}/page`],
    ["src/room/hear/bank", `${HOME}/host`],
    ["src/room/boardparts/bank", `${HOME}/hud`],
    ["src/draw/mapmarks/banks", `${HOME}/marks`],
    // The tests. The last one is about more than one layer: in at the door, to a teller, and what the owner's device hears of it.
    ["src/play/indoors/tellers.test", `${HOME}/player.test`],
    ["src/room/bankpage.test", `${HOME}/page.test`],
    ["src/play/bank.test", `${HOME}/visit.test`],
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
