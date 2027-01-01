// Part X34 of the refactor of Crime or Die: everybody's own hit list goes to its folder, all layers and their tests in one run. How to run it,
// and what to look at after: README.md in this folder. What a feature is, and what stays where it is:
// docs/crime-or-die/refactor/moving-a-feature.md.
//
// Every layer is a file of its own by then and goes through its list, so nothing in here is more than a move. What a car on somebody's list is
// called goes to a small file in `play/`: the town asks it of every loose car, and a page knows those cars by that name.
// By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json`, the documents, the two style sheets, and the
// picture of the app, because it is a part of a list in `designer/phone.tsx`.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/hitlist";

export const PLAN = planOf({
  name: "X34, everybody's own hit list",
  files: [
    ["src/play/hitlist", `${HOME}/rules`],
    ["src/play/places/hitlist", `${HOME}/places`],
    ["src/room/aims", `${HOME}/host`],
    ["src/room/round/hits", `${HOME}/round`],
    ["src/room/mirror/hits", `${HOME}/page`],
    ["src/draw/hitlist", `${HOME}/draw`],
    ["src/draw/mapmarks/hitlist", `${HOME}/marks`],
    ["src/room/boardparts/hits", `${HOME}/hud`],
    ["src/room/hitline", `${HOME}/hud-line`],
    ["src/room/apps/hitlist", `${HOME}/app`],
    ["src/room/hitlist", `${HOME}/app-cards`],
    ["src/room/hitwhere", `${HOME}/app-where`],
    // The tests. The last one is about the app and the line.
    ["src/play/hitlist.test", `${HOME}/rules.test`],
    ["src/room/aims.test", `${HOME}/host.test`],
    ["src/room/hitsround.test", `${HOME}/round.test`],
    ["src/draw/hitlist.test", `${HOME}/draw.test`],
    ["src/room/hitlist.test", `${HOME}/screen.test`],
  ],
  beside: [["src/room/aims.json", `${HOME}/host.json`]],
  moves: [
    {
      from: "src/play/hitlist",
      to: `${HOME}/types`,
      about:
        "What others know of a hit list: a job on it, which kinds there are, and what can become of one.",
      names: ["KINDS", "HitKind", "Hit", "HitList", "What"],
    },
    {
      from: "src/play/hitlist",
      to: "src/play/aimed",
      about:
        "What a parked car is called in the town that only one player is after, in `Loose.from`. Their hit list itself is in `features/hitlist/`.",
      names: ["aimOf", "aimed", "MOST_AIMS"],
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
