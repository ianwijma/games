// Part X11 of the refactor of Crime or Die: the rafts go to their folder, so what breaks off a wooden pier and floats away. All layers and
// their tests in one run. How to run it, and what to look at after: README.md in this folder. What a feature is, and what stays where it is:
// docs/crime-or-die/refactor/moving-a-feature.md.
//
// Every layer goes through its list by then, so nothing in here is more than a move. One raft by itself goes to a file of its own beside the
// rules: how it floats, and when a boat is tied to it. Its part of the wire is only who hears of it. The bytes share one with the oil, so
// those stay in `room/wire/afloat.ts`. The holes of `draw/piers.ts` stay in `draw/`, in a small file, because the ground is painted with them.
// By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/rafts";

export const PLAN = planOf({
  name: "X11, the rafts",
  files: [
    ["src/play/rafts", `${HOME}/rules`],
    ["src/room/mirror/rafts", `${HOME}/page`],
    ["src/room/wire/rafts", `${HOME}/wire`],
    ["src/draw/piers", `${HOME}/draw`],
    // The tests, and their helper. The last two are about more than one layer: a pier of a real city, and the save.
    ["src/play/testrafts", `${HOME}/testrafts`],
    ["src/play/floating.test", `${HOME}/rules-raft.test`],
    ["src/play/town/piers.test", `${HOME}/rules.test`],
    ["src/draw/rafts.test", `${HOME}/draw.test`],
    ["src/play/rafts.test", `${HOME}/adrift.test`],
    ["src/room/raftsave.test", `${HOME}/save.test`],
  ],
  beside: [
    ["src/play/floating.json", `${HOME}/rules-raft.json`],
    ["src/draw/rafts.json", `${HOME}/draw.json`],
  ],
  moves: [
    {
      from: "src/play/rafts",
      to: `${HOME}/rules-raft`,
      about:
        "One part of a pier that floats: where it is, how the wind, the shore and a boat move it, how it falls apart, and when a boat is tied to it.",
      names: [
        ...["abs", "atan2", "cos", "exp", "hypot", "max", "min", "PI", "sin"],
        ...["DRIFTS", "OFF", "TAKES", "STOPS", "TURNS", "MOST_SPIN", "WEIGHS", "SHOVE", "LOOKS"],
        ...["TIED", "Wet", "Pose", "Raft", "EDGE", "roundOf", "hangsOn", "leansOn"],
      ],
    },
    {
      from: "src/draw/piers",
      to: "src/draw/pierholes",
      about:
        "The holes in a pier that broke: which of them somebody can see, and what is painted on the ground there. What stands and floats there is up to the rafts.",
      names: ["NO_ZONE", "ROUND", "holesIn", "holeMesh"],
    },
  ],
  exports: [
    {
      ...{ file: `${HOME}/rules-raft`, name: "LOOKS" },
      why: "All of them together say whose turn it is to look at the shore.",
    },
    {
      ...{ file: `${HOME}/rules-raft`, name: "Wet" },
      why: "All of them together are asked about the same water.",
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
