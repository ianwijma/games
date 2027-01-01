// Part X32 of the refactor of Crime or Die: what others may ask of a run of days goes to a file of its own in `play/`, before the screens of a
// day go to their folder. How to run it, and what to look at after: README.md in this folder.
//
// A screen in a feature folder may take no value from `room/`, and two features ask already whether it is day. So what any of them asks is
// the contract, `play/run.ts`. How a run goes on and what a save has of it stays in `room/run.ts`: only the core of a room asks that. Where a
// team can begin its day goes down too, as a whole file, because the morning asks it. The screens themselves are for `feature-day.mjs`.
// By hand, in the commits after it: the comments at the top of the files that gave something away, and the documents.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const ABOUT =
  "What a run of days is, and what others may ask of it: a screen of the day, and every feature that wants to know whether it is day. Only\n" +
  " * types and small questions. How a run goes on, and what a save has of it, is in `room/run.ts`.";

export const PLAN = planOf({
  name: "X32, what others may ask of the day",
  files: [["src/room/homes", "src/play/homes"]],
  moves: [
    {
      from: "src/room/run",
      to: "src/play/run",
      about: ABOUT,
      names: [
        ...["LAST_CALL", "EVENING", "PATIENCE", "GOES", "VOTE"],
        ...["Tally", "Row", "Report", "PHASES", "Phase", "Run"],
        ...["isWaiting", "isDay", "madeIt", "canForce"],
      ],
    },
    // How the day stands, for the top of the screen: the whole board asks it, and the app about the day.
    { from: "src/room/today", to: "src/play/run", names: ["dayNow"] },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
