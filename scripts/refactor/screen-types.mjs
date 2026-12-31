// Part K3 of the refactor of Crime or Die: three types that the cuts of the screen share go to small files, so that no cut has to
// edit a file of another one. The lists of the screen name them too. How to run it, and what to look at after: README.md in this
// folder.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

export const PLAN = planOf({
  name: "K3, the types of the screen",
  moves: [
    {
      from: "src/draw/play",
      to: "src/draw/other",
      about: "Another player, as a page shows them.",
      names: ["Other"],
    },
    {
      from: "src/designer/play",
      to: "src/designer/seen",
      about:
        "What the screen knows of the game. `play.tsx` looks at it a few times a second, and draws what is in here.",
      names: ["Seen"],
    },
    {
      from: "src/sound/hums",
      to: "src/sound/mate",
      about: "What there is to hear of another player.",
      names: ["Mate"],
    },
  ],
  edits: [
    {
      file: "src/designer/seen",
      in: "Seen",
      was: "interface Seen",
      is: "export interface Seen",
      why: "Only `play.tsx` knew it. The parts of the screen need it too.",
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
