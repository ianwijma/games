// Part X03 of the refactor of Crime or Die: the screen of the jobs for the whole group comes apart. `room/oddjobs.tsx` was the app on the
// phone, the line at the top, and what somebody says about their job, in one file with one style sheet. How to run it: README.md in this
// folder. `feature-jobs.mjs` moves what comes out of it into the folder of the jobs.
//
// The line at the top and the talk stay together, as `jobhud.tsx`. The app goes to `jobapp.tsx`, the cards that both of them show to
// `jobcards.tsx`, and where somebody has to go next to `jobnext.tsx`: of `jobcall.tsx` only the hook is left, that the whole board asks. What
// the team has to bring on a day goes down to `play/`, because a screen of a feature takes no values from `room/`. By hand, after it: the
// style sheet is cut in three.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const [ODD, CALL, CARDS] = ["src/room/oddjobs", "src/room/jobcall", "src/room/jobcards"];

export const PLAN = planOf({
  name: "X03, the screen of the jobs apart",
  files: [[ODD, "src/room/jobhud"]],
  moves: [
    {
      from: "src/room/run",
      to: "src/play/quota",
      about:
        "What the team has to bring to the bank on a day, and the rules of that which the owner picks.",
      names: [
        ...["DIFFICULTIES", "Difficulty", "GROWTHS", "Growth", "LENGTHS", "Length", "Rules"],
        ...["FIRST", "MORE", "PERCENT", "MOST", "quotaOf"],
      ],
    },
    { from: ODD, to: "src/play/jobsight", names: ["Wants"] },
    {
      from: ODD,
      to: CARDS,
      about:
        "The cards of the jobs for the whole group: what each is, what it pays, and how far a crew is. On the phone, and where somebody has one.",
      names: [
        ...["process", "TEST", "TICK", "CROSS", "PLAIN", "WHY_NOT", "Deck", "toDo", "Cards"],
        ...["Names", "stepText", "lineOf", "goalText", "GoalLine", "Steps"],
      ],
    },
    {
      from: ODD,
      to: "src/room/jobapp",
      about:
        "Odd Jobs, the app on the phone: which jobs there are and what they pay, and where theirs sends them next.",
      names: ["OddJobs"],
    },
    {
      from: CALL,
      to: "src/room/jobnext",
      about:
        "Where somebody has to go now for their job, and how far that is: the message on their phone, and the same at the top of Odd Jobs.",
      names: ["BEAT", "useNext", "ToDo", "JobCallCard", "NextPlace"],
    },
  ],
  exports: [
    { file: "src/play/quota", name: "MOST", why: "No wallet has more than that either." },
    ...["TICK", "CROSS", "Deck", "Cards", "Names", "lineOf", "GoalLine"].map((name) => ({
      ...{ file: CARDS, name },
      why: "The app, the line at the top or the talk shows it too.",
    })),
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
