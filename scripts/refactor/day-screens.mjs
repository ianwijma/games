// Part X32 of the refactor of Crime or Die: the screens of a day are cut so that each file is of one layer, before they go to their folder. How
// to run it, and what to look at after: README.md in this folder. What others may ask of a day went out before it: `day-contract.mjs`.
//
// Three files had two things in them. Who did best and worst comes out of the rules of a run, because only the report asks that. What the day
// says by itself comes out of the file of its app. And the message on the phone is a screen of the day, while the hook behind it is asked by
// the whole board: that one stays, and what both know of it stands with what the message says. By hand, in a commit after it: who loads which
// style sheet, and the comments at the top of the files that gave something away.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

export const PLAN = planOf({
  name: "X32, the screens of a day each in a file of their own",
  moves: [
    {
      from: "src/room/today",
      to: "src/room/daywords",
      about: "What the app about the day and a notice say in the same words.",
      names: ["whoFirst"],
    },
    {
      from: "src/room/run",
      to: "src/room/awards",
      about:
        "Who did best and worst on a day, and what everybody is remembered by at the end of a run: for the report. No screen.",
      names: [
        ...["Award", "dollars", "times", "Prize", "BEST", "WORST", "give"],
        ...["best", "worst", "highlights"],
      ],
    },
    {
      from: "src/room/today",
      to: "src/room/daynotices",
      about:
        "What everybody has to know at a moment of the day, one line at a time. What else happens in the city stands at the same place.",
      names: ["LOOK", "QUIET", "useNotices"],
    },
    {
      from: "src/room/buzz",
      to: "src/room/buzzcard",
      about:
        "The message about the day, on the phone that is still in their pocket (feedback 278). When it comes: `buzz.tsx`. What it says: `card.ts`.",
      names: ["BuzzCard"],
    },
    // What the board hands to the message and to the app: only a type, beside what the message says.
    { from: "src/room/buzz", to: "src/room/card", names: ["Buzz"] },
  ],
  exports: [
    {
      ...{ file: "src/room/daywords", name: "whoFirst" },
      why: "The app and the notice in the morning are two files now.",
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
