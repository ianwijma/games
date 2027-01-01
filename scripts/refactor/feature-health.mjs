// Part X24 of the refactor of Crime or Die: who goes down, is helped up, wakes up and is patched up goes to its folder. How to run it, and what
// to look at after: README.md in this folder. What a feature is, and what stays where it is: docs/crime-or-die/refactor/moving-a-feature.md.
//
// Every layer goes through its list by then, so nothing in here is more than a move. What stays is the floor of the whole game: how healthy
// somebody is and how much something hurts (`people/health.ts`), what hurts them (`play/world/harm.ts`), and what the whole screen knows of it
// (`designer/vitals.tsx`). And the hospital itself: the building and who is in it (`shops/`, `draw/hospitalthings/`), and its guards
// (`play/security.ts`). The prison (part X17) has no folder: only from here somebody gets there, so its place on the phone and its test come
// along. By hand, in the commits after it: `designer/healthparts.tsx` with its sheet `down.css` as `hud.tsx` and `hud.css`, because a test
// finds those by where they stand, and the paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/health";

export const PLAN = planOf({
  name: "X24, who goes down",
  files: [
    ["src/play/firstaid", `${HOME}/rules`],
    ["src/play/world/health", `${HOME}/player`],
    ["src/play/actions/health", `${HOME}/actions`],
    ["src/play/places/health", `${HOME}/places`],
    ["src/draw/mapmarks/health", `${HOME}/marks`],
    ["src/room/hear/health", `${HOME}/host`],
    ["src/room/mirror/health", `${HOME}/page`],
    ["src/designer/bill", `${HOME}/hud-bill`],
    // The tests on paper, and those on a street.
    ["src/play/goingdown.test", `${HOME}/player.test`],
    ["src/play/helping.test", `${HOME}/player-helping.test`],
    ["src/play/indoors/care.test", `${HOME}/player-bed.test`],
    ["src/room/mirror/health.test", `${HOME}/page.test`],
    // In a real city: into a hospital and out of it, the prison, and more than one player.
    ["src/play/hospital.test", `${HOME}/visit.test`],
    ["src/play/prison.test", `${HOME}/prison.test`],
    ["src/room/downtogether.test", `${HOME}/together.test`],
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
