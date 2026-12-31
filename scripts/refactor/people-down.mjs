// Part U7 of the refactor of Crime or Die: weapons, health and people move down, so that `shops/` takes nothing from `play/` or
// `traffic/` any more. How to run it, and what to look at after: README.md in this folder.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

export const PLAN = planOf({
  name: "U7, people down",
  files: [
    ["src/play/arms", "src/people/arms"],
    ["src/play/health", "src/people/health"],
    ["src/traffic/folk", "src/people/folk"],
    ["src/traffic/temper", "src/people/temper"],
  ],
  moves: [
    {
      from: "src/traffic/fences",
      to: "src/drive/fencekind",
      about:
        "What a fence, a wall or a piece of glass is like for a car, and for somebody on foot.",
      names: ["FenceKind"],
    },
    {
      from: "src/play/travel",
      to: "src/traffic/departures",
      about:
        "What trams, trains and buses tell to whoever travels with them. `rides.ts` drives them.",
      names: ["VehicleId", "Departure", "Standing", "Passes", "Passing", "Vehicles"],
    },
  ],
  edits: [
    {
      file: "src/shops/kind",
      in: "Effect",
      was: "see `play/health.ts`",
      is: "see `people/health.ts`",
      why: "A comment names the file that moved.",
    },
    {
      file: "src/shops/kind",
      in: "Effect",
      was: "see `play/arms.ts`",
      is: "see `people/arms.ts`",
      why: "A comment names the file that moved.",
    },
    {
      file: "src/play/lives",
      in: "kills",
      was: "see `CREW` in `traffic/folk.ts`",
      is: "see `CREW` in `people/folk.ts`",
      why: "A comment names the file that moved.",
    },
    {
      file: "src/play/fight",
      in: "top",
      was: "the weapons themselves are in `arms.ts`",
      is: "the weapons themselves are in `people/arms.ts`",
      why: "A comment names a file that no longer stands beside this one.",
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
