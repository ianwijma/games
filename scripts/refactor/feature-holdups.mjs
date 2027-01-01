// Part X01 of the refactor of Crime or Die: hold-ups go to their folder, all layers and their tests in one run. How to run it, and what to
// look at after: README.md in this folder. What a feature is, and what stays where it is: docs/crime-or-die/refactor/moving-a-feature.md.
//
// Every layer goes through its list by then, so nothing in here is more than a move. What others ask of a till goes to a small file in
// `play/`: whether there is one, and whether the shop is closed. The drawing was a part of the file of the jobs.
// By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/holdups";

export const PLAN = planOf({
  name: "X01, hold-ups",
  files: [
    ["src/play/holdups", `${HOME}/rules`],
    ["src/play/world/robbing", `${HOME}/player`],
    ["src/room/hear/holdups", `${HOME}/host`],
    ["src/room/mirror/holdups", `${HOME}/page`],
    ["src/room/boardparts/holdups", `${HOME}/hud`],
    // The tests. The last two are about more than one layer.
    ["src/play/holdups.test", `${HOME}/rules.test`],
    ["src/play/world/robbing.test", `${HOME}/player.test`],
    ["src/draw/till.test", `${HOME}/draw.test`],
    ["src/room/holduppage.test", `${HOME}/page.test`],
    ["src/room/holdup.test", `${HOME}/till.test`],
  ],
  moves: [
    {
      from: "src/play/holdups",
      to: "src/play/tills",
      about:
        "What everybody may ask of a till: whether there is one that somebody can empty, and whether the shop is closed after that.",
      names: ["shutKey", "mallKey", "isShut", "hasTill"],
    },
    {
      from: "src/draw/jobs",
      to: `${HOME}/draw`,
      about: "A hold-up in the picture: the bank notes that fly out of the till.",
      names: ["NOTES", "drawTill", "HOLDUPS"],
    },
  ],
  exports: ["shutKey", "mallKey"].map((name) => ({
    ...{ file: "src/play/tills", name },
    why: "A hold-up closes a shop under that name, and whoever asks whether it is closed looks for it.",
  })),
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
