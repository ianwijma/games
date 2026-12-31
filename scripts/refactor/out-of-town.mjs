// Part U1 of the refactor of Crime or Die: the values and types that others take from `play/town.ts` go to small files. That ends
// the last circle of files that take values from each other. How to run it, and what to look at after: README.md in this folder.
//
// `crosses` stays in `town.ts`: only a test takes it, and it shares the private type `Spot` with the class.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const TOWN = "src/play/town";

export const PLAN = planOf({
  name: "U1, out of town.ts",
  moves: [
    {
      from: TOWN,
      to: "src/play/loose",
      about: "A car that came loose from the traffic, and a trailer that nobody pulls.",
      names: ["Loose", "Dropped", "Standing", "standing"],
    },
    {
      from: TOWN,
      to: "src/play/guest",
      about: "Somebody who plays, as the town sees them, and their body.",
      names: ["Hero", "carOf", "Guest"],
    },
    {
      from: TOWN,
      to: "src/play/effects",
      about: "What burns, and what you see happen for a moment.",
      names: ["Fire", "Effect", "lastsFor", "Sight", "SWIMS", "SWIMS_FOR"],
    },
    {
      from: TOWN,
      to: "src/play/bang",
      about: "How far an explosion reaches, and what it pays. What it does is in `town.ts`.",
      names: ["BOOM", "STARS", "BIG", "Bang", "bangOf"],
    },
    {
      from: TOWN,
      to: "src/play/shove",
      about: "How somebody is hit: by what drives, by a bang or by a shot of the police.",
      names: ["HIT", "Shove", "Shot", "BODY"],
    },
    {
      from: TOWN,
      to: "src/play/boxes",
      about: "What drives in the traffic or stands on the street, as boxes to bump into.",
      names: ["TRACTOR", "boxOfTractor", "boxesOfHauler", "boxesOf", "onRampOf", "boxOfCart"],
    },
    {
      from: "src/play/jobs",
      to: "src/play/jobsight",
      about:
        "What everybody in the crew sees of a job, and what they can do there. The jobs are in `jobs.ts`.",
      names: ["JobStep", "DOES", "Does", "SPOTS", "JobSight"],
    },
  ],
  edits: [
    {
      file: "src/play/shells",
      in: "ROCKET",
      was: "see `Bang` in `town.ts`",
      is: "see `Bang` in `bang.ts`",
      why: "A comment names the file where `Bang` was.",
    },
    {
      file: "src/play/shells",
      in: "INSIDE",
      was: "see `BOOM` in `town.ts`",
      is: "see `BOOM` in `bang.ts`",
      why: "A comment names the file where `BOOM` was.",
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
